/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export: the whole app (retrieval + embedding model) runs in the browser,
  // so it deploys on Vercel with no server functions.
  output: "export",
  images: { unoptimized: true },
  webpack: (config) => {
    // transformers.js ships Node-only backends we never use in the browser.
    config.resolve.alias = {
      ...config.resolve.alias,
      sharp$: false,
      "onnxruntime-node$": false,
    };
    return config;
  },
};

export default nextConfig;
