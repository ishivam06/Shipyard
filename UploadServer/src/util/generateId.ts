import { randomBytes } from "crypto";

const MAX_LEN = 7;

export function generate() {
  const bytes = randomBytes(MAX_LEN);
  const subSet = "123456789qwertyuiopasdfghjklzxcvbnm";

  let ans = "";

  for (let i = 0; i < MAX_LEN; i++) {
    ans += subSet[bytes[i] % subSet.length];
  }

  return ans;
}