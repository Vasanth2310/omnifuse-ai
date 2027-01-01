import { NextResponse } from "next/server";
import { currentUser } from "@clerk/nextjs/server";

const FUSE_MODELS = [
  "nvidia/nemotron-3.5-lightning:free",
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "z-ai/glm-5.3:free",
];

export async function POST(req) {
  try {
    const user = await currentUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { prompt, responses } = await req.json();
    if (!prompt || !Array.isArray(responses) || responses.length < 2) {
      return NextResponse.json(
        { error: "prompt and at least 2 model responses are required" },
        { status: 400 }
      );
    }

    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "OPENROUTER_API_KEY is not configured" },
        { status: 500 }
      );
    }

    const formatted = responses
      .map((r) => `### ${r.model}\n${r.content}`)
      .join("\n\n---\n\n");

    const systemPrompt =
      "You are OmniFuse Synthesizer. Compare the multiple AI answers below to the user's prompt. " +
      "Respond concisely in clean Markdown with exactly three sections:\n" +
      "1. **Best Combined Answer** (the strongest, most accurate synthesis)\n" +
      "2. **Key Agreements** (bullet points)\n" +
      "3. **Differences / Conflicts** (bullet points, or note if answers align)";

    const userPrompt = `User prompt:\n${prompt}\n\nModel answers:\n\n${formatted}`;

    let lastError = "Failed to synthesize responses";
    for (const model of FUSE_MODELS) {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
          "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
          "X-Title": "OmniFuse AI",
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        const choice = data?.choices?.[0]?.message;
        const text =
          choice?.content?.trim() ||
          choice?.reasoning?.trim() ||
          "No synthesis returned.";
        return NextResponse.json({ fused: text, modelId: model });
      }

      lastError = data?.error?.message ?? `OpenRouter error (${response.status})`;
      if (response.status !== 429) break;
    }

    return NextResponse.json({ error: lastError }, { status: 502 });
  } catch (err) {
    console.error("POST /api/fuse error:", err);
    return NextResponse.json(
      { error: "Failed to fuse responses", details: err?.message ?? String(err) },
      { status: 500 }
    );
  }
}
