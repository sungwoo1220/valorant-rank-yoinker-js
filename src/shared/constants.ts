import { join } from "path";

const ROOT_DIR = process.env.VRYJS_ROOT ?? ".";

export const CACHE_DIR = join(ROOT_DIR, "cache");
export const LOGS_DIR = join(ROOT_DIR, "logs");
export const CONFIG_FILE_PATH = join(ROOT_DIR, "config.yaml");
export const COMPETITIVE_PAGE_SIZE = 20;
// one shared params shape so axios-cache-interceptor dedupes page-0 requests
export const COMPETITIVE_PAGE0 = {
  queue: "competitive",
  startIndex: 0,
  endIndex: COMPETITIVE_PAGE_SIZE,
};
