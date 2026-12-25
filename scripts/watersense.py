"""Read just the four named EPA exports, without extracting archive paths."""
import csv
import io
import json
import sys
import zipfile

exports = {
    "bath-faucet": ("LavatoryFaucets", "Maximum Flow Rate (gpm)", "Faucet"),
    "showerhead": ("Showerheads", "Maximum Flow Rate (gpm)", None),
    "irrigation-controller": ("WeatherBasedIrrigationControllers", "Maximum Station or Zone Capacity", "Standalone"),
    "ro-system": ("ReverseOsmosisSystems", "Efficiency Rating (%)", None),
}

def read_archive(path):
    result = {}
    dates = set()
    with zipfile.ZipFile(path) as archive:
        for category, (table, field, product_type) in exports.items():
            name = f"WaterSense-Products-{table}.csv"
            if archive.namelist().count(name) != 1 or archive.getinfo(name).file_size > 16000000:
                raise ValueError(f"Invalid WaterSense export for {category}")
            dates.add(archive.getinfo(name).date_time[:3])
            with archive.open(name) as data:
                rows = csv.DictReader(io.TextIOWrapper(data, encoding="utf-8-sig", newline=""))
                products = []
                for row in rows:
                    if None in row or None in row.values():
                        raise ValueError(f"Malformed row in {table}")
                    products.append(dict(brand=row["Brand Name"].strip(), model=row["Model Number"].strip(),
                        codes=row["Universal Product Code(s)"].strip(), value=row[field].strip(),
                        eligible=not product_type or row["Product Type"] == product_type))
                if not products:
                    raise ValueError(f"Empty WaterSense export for {category}")
                result[category] = products
    if len(dates) != 1:
        raise ValueError("Mixed WaterSense snapshots")
    return dict(date="%04d-%02d-%02d" % dates.pop(), tables=result)

if __name__ == "__main__":
    json.dump(read_archive(sys.argv[1]), sys.stdout)
