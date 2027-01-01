export type CardDetails = {
  number: string;
  holderName: string;
  expMonth: number;
  expYear: number;
  cvv: string;
};

type BeehiveSDK = {
  setPublicKey(key: string): void;
  is3DSAvailable(): Promise<boolean>;
  authenticate3DS(options: { card: CardDetails; amount: number; installments: number; currency: "brl" }): Promise<unknown>;
  encrypt(card: CardDetails): Promise<string>;
};

let sdkLoad: Promise<BeehiveSDK> | undefined;

function loadSDK() {
  if (sdkLoad) return sdkLoad;
  sdkLoad = new Promise<BeehiveSDK>((resolve, reject) => {
    const script = document.createElement("script");
    const timer = window.setTimeout(() => { script.remove(); reject(Error("sdk")); }, 10000);
    script.src = "https://api.conta.paybeehive.com.br/v1/js";
    script.onload = () => {
      window.clearTimeout(timer);
      const sdk = (window as Window & { BeehivePay?: BeehiveSDK }).BeehivePay;
      if (sdk) resolve(sdk);
      else { script.remove(); reject(Error("sdk")); }
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      script.remove();
      reject(Error("sdk"));
    };
    document.head.append(script);
  }).catch(error => { sdkLoad = undefined; throw error; });
  return sdkLoad;
}

export async function tokenizeCard(card: CardDetails, amount: number, installments: number) {
  const response = await fetch("/api/pix", { cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(10000) });
  const { publicKey } = await response.json();
  if (!response.ok || typeof publicKey !== "string" || !publicKey.startsWith("pk_")) throw Error("configuration");
  const sdk = await loadSDK();
  sdk.setPublicKey(publicKey);
  if (await sdk.is3DSAvailable()) {
    const outcome = await sdk.authenticate3DS({ card, amount, installments, currency: "brl" });
    if (outcome === false) throw Error("authentication");
  }
  const hash = await sdk.encrypt(card);
  if (typeof hash !== "string" || !/^bhp_tok_[A-Za-z0-9_-]{12,}$/.test(hash)) throw Error("token");
  return hash;
}
