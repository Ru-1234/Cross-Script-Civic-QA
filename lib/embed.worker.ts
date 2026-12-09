/// <reference lib="webworker" />
/**
 * Runs multilingual-e5-small inside the visitor's browser (ONNX Runtime Web via
 * transformers.js). Weights are downloaded once from the Hugging Face model hub
 * and cached by the browser. No text is sent to any API.
 */
import { pipeline, env, type FeatureExtractionPipeline } from "@huggingface/transformers";
import { EMBEDDING_DTYPE, EMBEDDING_MODEL } from "./dense";

env.allowLocalModels = false;

let extractor: Promise<FeatureExtractionPipeline> | null = null;

// transformers.js' overloaded pipeline() signature is too large for TypeScript to resolve; narrow it here.
const createExtractor = pipeline as unknown as (
  task: "feature-extraction",
  model: string,
  options: Record<string, unknown>,
) => Promise<FeatureExtractionPipeline>;

function load(): Promise<FeatureExtractionPipeline> {
  extractor ??= createExtractor("feature-extraction", EMBEDDING_MODEL, {
    dtype: EMBEDDING_DTYPE,
    progress_callback: (p: { status: string; progress?: number; file?: string }) => {
      if (p.status === "progress" && typeof p.progress === "number" && p.file?.endsWith(".onnx")) {
        self.postMessage({ type: "progress", progress: p.progress });
      }
    },
  }) as Promise<FeatureExtractionPipeline>;
  return extractor;
}

self.onmessage = async (e: MessageEvent<{ id: number; type: "load" | "embed"; texts?: string[] }>) => {
  const { id, type, texts } = e.data;
  try {
    const model = await load();
    if (type === "load") {
      self.postMessage({ id, type: "ready" });
      return;
    }
    const out = await model(texts ?? [], { pooling: "mean", normalize: true });
    self.postMessage({ id, type: "result", vectors: out.tolist() });
  } catch (err) {
    extractor = null;
    self.postMessage({ id, type: "error", message: err instanceof Error ? err.message : String(err) });
  }
};
