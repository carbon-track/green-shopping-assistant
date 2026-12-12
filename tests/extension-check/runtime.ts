// In-page transport for the local replay only. Never touch the browser's chrome object.
type Listener = (message: unknown, sender: { id:string; frameId:number; url:string }, reply:(result:unknown)=>void) => unknown;
let listener: Listener;
export const chrome = {
  runtime: {
    id: 'local-replay',
    onMessage: { addListener(fn: Listener) { listener = fn; } },
    sendMessage(message: unknown) {
      const sender = { id:'local-replay', frameId:0, url:'https://www.amazon.com/dp/ZZCLEAN001' };
      return new Promise(resolve => {
        if (!listener(message, sender, resolve)) resolve(null);
      });
    },
  },
  storage: { local: { get: async () => ({}), set: async () => {} }, onChanged: { addListener() {} } },
};
