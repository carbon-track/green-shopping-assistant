// Isolated Chromium fixture only. Simulates an unrelated right-edge shopping widget.
const button = document.createElement('button');
button.textContent = 'Other tips';
button.style.cssText = 'position:fixed;right:0;top:70px;z-index:2147483647;height:44px';
const overlay = document.createElement('iframe');
overlay.title = 'Other shopping preview';
overlay.style.cssText = 'position:fixed;right:0;top:120px;width:310px;height:500px;border:0;z-index:2147483647';
overlay.srcdoc = '<div style="margin-top:110px;background:#eee;padding:24px">Other shopping preview</div>';
button.onpointerdown = event => event.stopPropagation();
button.onclick = () => {
  if (overlay.isConnected) overlay.remove();
  else document.body.append(overlay);
};
document.body.append(button);
