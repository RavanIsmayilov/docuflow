export type Transport = (path: string, init: RequestInit) => Promise<Response>;

let transport: Transport = (path, init) => fetch(path, init);

export function installTransport(next: Transport) {
  transport = next;
}

export function send(path: string, init: RequestInit) {
  return transport(path, init);
}
