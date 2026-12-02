import {
  createCacheInterceptor,
  createRateLimitInterceptor,
} from "@tqman/axios-interceptor-suite";
import axios from "axios";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bypassRateLimitOnCacheHit } from "../src/connection/helpers";

// Real http server: axios keeps its default adapter (a name list, as in
// production), so only a cache hit turns config.adapter into a function.
let hits = 0;
const server = createServer((_, res) => {
  hits++;
  res.setHeader("content-type", "application/json");
  res.end('"ok"');
});
let base = "";

beforeAll(async () => {
  await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
});

function makeInstance(withBypass: boolean) {
  const instance = axios.create();
  let slots = 0;

  // Registered first => runs last, after the rate limiter: counts slot users.
  instance.interceptors.request.use(config => {
    if (!(config as any).bypassRateLimit) slots++;
    return config;
  });
  createRateLimitInterceptor(instance, { count: 100, interval: 10 });
  if (withBypass) bypassRateLimitOnCacheHit(instance);
  createCacheInterceptor(instance);

  return { instance, slots: () => slots };
}

describe("cache hits and the rate limiter", () => {
  it("same GET x5 -> 1 network call, 1 rate-limit slot", async () => {
    hits = 0;
    const { instance, slots } = makeInstance(true);
    await Promise.all(
      Array.from({ length: 5 }, () => instance.get(`${base}/a`)),
    );
    expect({ network: hits, slots: slots() }).toEqual({ network: 1, slots: 1 });
  });

  it("control: without the bypass every cache hit takes a slot", async () => {
    hits = 0;
    const { instance, slots } = makeInstance(false);
    await Promise.all(
      Array.from({ length: 5 }, () => instance.get(`${base}/b`)),
    );
    expect({ network: hits, slots: slots() }).toEqual({ network: 1, slots: 5 });
  });
});
