"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ECLIPSE_AI_KEY,
  ECLIPSE_MODELS_ENDPOINT,
} from "@/lib/eclipse-ai";

/**
 * Eclipse 官方中转的模型价格表（浏览器端实时拉取）。
 *
 * dev 下走 src/app/api/eclipse-ai/models/route.ts 的 dev-only 同源代理
 * （trailingSlash: true，路径需带尾斜杠）；生产为纯静态导出、直连真实
 * 接口，因此要求 api.b4qaq.cn 对文档站返回 Access-Control-Allow-Origin。
 */
const DEV_PROXY_ENDPOINT = "/api/eclipse-ai/models/";
const MODELS_ENDPOINT =
  process.env.NODE_ENV === "development"
    ? DEV_PROXY_ENDPOINT
    : ECLIPSE_MODELS_ENDPOINT;

type AiModel = {
  id: string;
  provider?: string;
  priceInput: number;
  priceOutput: number;
  unit?: string;
};

function formatPrice(value: number): string {
  return value === 0 ? "免费" : `¥${value}`;
}

/**
 * 成本例子参数：读一份 5000 字说明书 + 写一篇 1000 字文案，每天 200 次。
 * 与模型列表实时联动——取「输入+输出单价之和」最高的模型代入计算。
 */
const EXAMPLE_INPUT_CHARS = 5000;
const EXAMPLE_OUTPUT_CHARS = 1000;
const EXAMPLE_DAILY_CALLS = 200;

/** 金额文案：< 0.1 元用「分钱」，其余用「元」 */
function formatExampleCost(value: number): string {
  if (value < 0.1) return `约 ${(value * 100).toFixed(1)} 分钱`;
  return `约 ${value.toFixed(2)} 元`;
}

export function AiModels() {
  const [models, setModels] = useState<AiModel[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** 价格最高的模型（输入+输出单价之和），用于动态成本例子 */
  const flagship = useMemo(() => {
    if (!models || models.length === 0) return null;
    return [...models].sort(
      (a, b) => b.priceInput + b.priceOutput - (a.priceInput + a.priceOutput),
    )[0];
  }, [models]);

  const exampleCost = useMemo(() => {
    if (!flagship) return null;
    const perCall =
      (EXAMPLE_INPUT_CHARS * flagship.priceInput +
        EXAMPLE_OUTPUT_CHARS * flagship.priceOutput) /
      1_000_000;
    return { perCall, daily: perCall * EXAMPLE_DAILY_CALLS };
  }, [flagship]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(MODELS_ENDPOINT, {
          headers: { Authorization: `Bearer ${ECLIPSE_AI_KEY}` },
        });
        if (!res.ok) {
          throw new Error(`接口返回 ${res.status}`);
        }
        const json = (await res.json()) as { data: AiModel[] };
        if (!cancelled) setModels(json.data);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <div className="my-6 rounded-lg border border-fc-border bg-fc-muted px-4 py-3 text-sm text-fc-muted-foreground">
        模型价格暂时拉取失败（{error}），请稍后刷新页面重试。
      </div>
    );
  }

  if (!models) {
    return (
      <div className="my-6 animate-pulse text-sm text-fc-muted-foreground">
        模型列表加载中…
      </div>
    );
  }

  return (
    <div className="my-6">
      {flagship && exampleCost && (
        <div className="mb-4 rounded-lg border border-fc-border bg-fc-muted/50 px-4 py-3 text-sm">
          <p className="m-0">
            举个例子：如果你使用的是{" "}
            <code>{flagship.id}</code>——目前价格最高的模型，价格为输入{" "}
            <b>{flagship.priceInput}</b> 元、输出 <b>{flagship.priceOutput}</b>{" "}
            元每百万 token。让它读一份 {EXAMPLE_INPUT_CHARS} 字的产品说明书、再写一篇{" "}
            {EXAMPLE_OUTPUT_CHARS} 字的推广文案，一次成本
            {formatExampleCost(exampleCost.perCall)}；如果每天做 {EXAMPLE_DAILY_CALLS}{" "}
            次这样的操作，一天总共{formatExampleCost(exampleCost.daily)}。
          </p>
        </div>
      )}
      <table>
        <thead>
          <tr>
            <th>模型名称</th>
            <th>输入价格/MTok</th>
            <th>输出价格/MTok</th>
          </tr>
        </thead>
        <tbody>
          {models.map((model) => (
            <tr key={model.id}>
              <td>{model.id}</td>
              <td>{formatPrice(model.priceInput)}</td>
              <td>{formatPrice(model.priceOutput)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
