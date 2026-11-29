import type { ValorantApi } from "..";
import type { RsoUserInfo } from "../types";

export async function getRsoUserInfo(this: ValorantApi): Promise<RsoUserInfo> {
  const { data } = await this.local.getRsoUserInfo();
  // The client returns the raw body, so userInfo is still a JSON string
  // (its type says parsed because v2 types the schema's output).
  return JSON.parse(data.userInfo as unknown as string);
}
