export default [
  {
    model: "GPT",
    icon: "/gpt.png",
    premium: false,
    enable: true,
    subModel: [
      { name: "GPT 4.1 Mini", premium: false, id: "openai/gpt-4.1-mini" },
      { name: "GPT 4.1 Nano", premium: false, id: "openai/gpt-4.1-nano" },
      { name: "GPT 4.1", premium: true, id: "openai/gpt-4.1" },
    ],
  },
  {
    model: "Gemini",
    icon: "/gemini.png",
    premium: false,
    enable: true,
    subModel: [
      { name: "Gemma 4 26B (Free)", premium: false, id: "google/gemma-4-26b-a4b-it:free" },
      { name: "Gemma 4 31B (Free)", premium: false, id: "google/gemma-4-31b-it:free" },
      { name: "Gemini 2.5 Flash Lite", premium: true, id: "google/gemini-2.5-flash-lite" },
      { name: "Gemini 2.5 Pro", premium: true, id: "google/gemini-2.5-pro-preview" },
    ],
  },
  {
    model: "DeepSeek",
    icon: "/deepseek.png",
    premium: false,
    enable: true,
    subModel: [
      { name: "DeepSeek V4.1 Flash", premium: false, id: "deepseek/deepseek-v4.1-flash-1214" },
    ],
  },
  {
    model: "Llama",
    icon: "/llama.png",
    premium: true,
    enable: false,
    subModel: [
      { name: "Llama 3.3 70B Instruct", premium: true, id: "meta-llama/llama-3.3-70b-instruct" },
    ],
  },
];
