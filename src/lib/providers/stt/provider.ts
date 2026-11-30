import { createSarvamSttProvider } from "./sarvam-provider";
import { SttProvider } from "./types";

let overrideProvider: SttProvider | null = null;

export function getSttProvider(): SttProvider {
  return overrideProvider ?? createSarvamSttProvider();
}

export function setSttProviderForTest(provider: SttProvider | null): void {
  overrideProvider = provider;
}
