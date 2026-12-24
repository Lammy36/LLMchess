export interface ModelLogoMatch {
  slug: string;
  src: string;
  label: string;
  /** Monochrome SVGs use black fills (currentColor) and look crisp on a light chip. */
  monochrome: boolean;
}

interface LogoRule {
  pattern: RegExp;
  slug: string;
  label: string;
  monochrome?: boolean;
}

/**
 * Curated rules mapping famous proprietary & open-source model names to
 * real official SVG logos bundled from @lobehub/icons-static-svg.
 * Ordered most-specific first so e.g. "gemma" beats "google" and "claude" beats "anthropic".
 */
const MODEL_LOGO_RULES: LogoRule[] = [
  // Alibaba / Qwen
  { pattern: /\b(qwen\d*|qwq|qvq|tongyi[-_ ]?qianwen|qianwen)\b/i, slug: 'qwen-color', label: 'Qwen' },
  { pattern: /qwen/i, slug: 'qwen-color', label: 'Qwen' },

  // DeepSeek
  { pattern: /deepseek/i, slug: 'deepseek-color', label: 'DeepSeek' },
  { pattern: /\bds[-_ ]?(r1|r2|v2|v3|coder|chat)\b/i, slug: 'deepseek-color', label: 'DeepSeek' },

  // Anthropic / Claude
  { pattern: /\b(claude|sonnet|opus|haiku)\b/i, slug: 'claude-color', label: 'Claude' },
  { pattern: /claude/i, slug: 'claude-color', label: 'Claude' },
  { pattern: /anthropic/i, slug: 'anthropic', label: 'Anthropic', monochrome: true },

  // OpenAI / GPT / o-series / Codex / Sora / DALL-E
  { pattern: /codex/i, slug: 'codex-color', label: 'Codex' },
  { pattern: /\bsora\b/i, slug: 'sora-color', label: 'Sora' },
  { pattern: /dall[-_ ]?e/i, slug: 'dalle-color', label: 'DALL-E' },
  { pattern: /\b(gpt[-_ ]?[345o]|chatgpt|o[134][-_ ]?(mini|pro|preview|high|low)?|davinci|openai)\b/i, slug: 'openai', label: 'OpenAI', monochrome: true },
  { pattern: /gpt/i, slug: 'openai', label: 'OpenAI', monochrome: true },

  // Google / Gemini / Gemma / PaLM / DeepMind
  { pattern: /gemma/i, slug: 'gemma-color', label: 'Gemma' },
  { pattern: /gemini/i, slug: 'gemini-color', label: 'Gemini' },
  { pattern: /\bpalm[-_ ]?2?\b/i, slug: 'palm-color', label: 'PaLM' },
  { pattern: /deepmind/i, slug: 'deepmind-color', label: 'DeepMind' },

  // Meta / Llama (match Ollama before substring "llama")
  { pattern: /\bollama\b/i, slug: 'ollama', label: 'Ollama', monochrome: true },
  { pattern: /\b(llama|codellama|code[-_ ]llama|meta[-_ ]?llama|llama[-_ ]?guard)\b/i, slug: 'meta-color', label: 'Meta Llama' },
  { pattern: /llama/i, slug: 'meta-color', label: 'Meta Llama' },
  { pattern: /\bmeta[-_ ]?ai\b/i, slug: 'metaai-color', label: 'Meta AI' },

  // xAI / Grok
  { pattern: /grok/i, slug: 'grok', label: 'Grok', monochrome: true },
  { pattern: /\b(xai|x[-_ ]ai)\b/i, slug: 'xai', label: 'xAI', monochrome: true },

  // Mistral
  { pattern: /\b(mistral|mixtral|codestral|pixtral|devstral|magistral|ministral|mathstral)\b/i, slug: 'mistral-color', label: 'Mistral' },
  { pattern: /mistral/i, slug: 'mistral-color', label: 'Mistral' },

  // Zhipu / GLM / ChatGLM / CodeGeeX
  { pattern: /codegeex/i, slug: 'codegeex-color', label: 'CodeGeeX' },
  { pattern: /\bglmv\b/i, slug: 'glmv-color', label: 'GLM-V' },
  { pattern: /\b(chatglm|glm[-_ ]?\d|cogvlm|cogagent|zhipu)\b/i, slug: 'chatglm-color', label: 'ChatGLM' },
  { pattern: /glm/i, slug: 'chatglm-color', label: 'GLM' },
  { pattern: /\bz\.?ai\b/i, slug: 'zai', label: 'Z.ai', monochrome: true },

  // Moonshot / Kimi
  { pattern: /kimi/i, slug: 'kimi-color', label: 'Kimi' },
  { pattern: /moonshot/i, slug: 'moonshot', label: 'Moonshot', monochrome: true },

  // MiniMax / Hailuo
  { pattern: /hailuo/i, slug: 'hailuo-color', label: 'Hailuo' },
  { pattern: /\b(minimax|abab\d)\b/i, slug: 'minimax-color', label: 'MiniMax' },

  // Cohere / Command / Aya
  { pattern: /\baya\b/i, slug: 'aya-color', label: 'Aya' },
  { pattern: /\bcommand[-_ ]?(a|r|r\+|light|nightly)\b/i, slug: 'commanda-color', label: 'Command' },
  { pattern: /cohere/i, slug: 'cohere-color', label: 'Cohere' },

  // Perplexity / Sonar
  { pattern: /\b(perplexity|pplx|sonar)\b/i, slug: 'perplexity-color', label: 'Perplexity' },

  // 01.AI / Yi
  { pattern: /\b(yi[-_ ]?(1\.5|34b|6b|9b|large|medium|lightning|vision|coder|chat)|01[-_.]?ai)\b/i, slug: 'yi-color', label: 'Yi' },

  // Baichuan
  { pattern: /baichuan/i, slug: 'baichuan-color', label: 'Baichuan' },

  // ByteDance / Doubao / Seed
  { pattern: /doubao/i, slug: 'doubao-color', label: 'Doubao' },
  { pattern: /\b(bytedance|skylark)\b/i, slug: 'bytedance-color', label: 'ByteDance' },

  // Baidu / ERNIE / Wenxin
  { pattern: /\b(ernie|wenxin)\b/i, slug: 'wenxin-color', label: 'ERNIE' },
  { pattern: /baidu/i, slug: 'baidu-color', label: 'Baidu' },

  // Tencent / Hunyuan / Yuanbao
  { pattern: /hunyuan/i, slug: 'hunyuan-color', label: 'Hunyuan' },
  { pattern: /yuanbao/i, slug: 'yuanbao-color', label: 'Yuanbao' },
  { pattern: /tencent/i, slug: 'tencent-color', label: 'Tencent' },

  // iFlytek / Spark
  { pattern: /\b(iflytek|sparkdesk|xfyun|spark[-_ ]?(pro|max|lite|ultra))\b/i, slug: 'spark-color', label: 'Spark' },

  // StepFun
  { pattern: /\b(stepfun|step[-_ ]?[123]|step[-_ ]?r1)\b/i, slug: 'stepfun-color', label: 'StepFun' },

  // InternLM
  { pattern: /internlm|internvl/i, slug: 'internlm-color', label: 'InternLM' },

  // NVIDIA / Nemotron
  { pattern: /\b(nemotron|nvidia|nvlm)\b/i, slug: 'nvidia-color', label: 'NVIDIA' },

  // Microsoft / Phi / Copilot
  { pattern: /\b(phi[-_ ]?[234]|wizardlm|orca[-_ ]?2)\b/i, slug: 'microsoft-color', label: 'Microsoft Phi' },
  { pattern: /github[-_ ]?copilot/i, slug: 'githubcopilot', label: 'GitHub Copilot', monochrome: true },
  { pattern: /copilot/i, slug: 'copilot-color', label: 'Copilot' },
  { pattern: /microsoft/i, slug: 'microsoft-color', label: 'Microsoft' },

  // Amazon / Nova / Bedrock
  { pattern: /\b(amazon[-_ ]?nova|nova[-_ ]?(pro|lite|micro|premier))\b/i, slug: 'nova-color', label: 'Amazon Nova' },
  { pattern: /bedrock/i, slug: 'bedrock-color', label: 'Bedrock' },
  { pattern: /\b(aws|amazon)\b/i, slug: 'aws-color', label: 'AWS' },

  // Hugging Face / Open-source favorites
  { pattern: /\b(smollm|starcoder|zephyr|bloom|flan|hugging[-_ ]?face|hf)\b/i, slug: 'huggingface-color', label: 'Hugging Face' },

  // IBM / Granite
  { pattern: /\b(granite|ibm)\b/i, slug: 'ibm', label: 'IBM Granite', monochrome: true },

  // LG / EXAONE
  { pattern: /\b(exaone|lgai)\b/i, slug: 'lg-color', label: 'EXAONE' },

  // AI21 / Jamba
  { pattern: /\b(jamba|jurassic|ai21)\b/i, slug: 'ai21-brand-color', label: 'AI21' },

  // AllenAI / OLMo / Molmo / Tulu
  { pattern: /\b(olmo|molmo|tulu|allenai|ai2)\b/i, slug: 'ai2-color', label: 'AI2' },

  // Databricks / DBRX
  { pattern: /\b(dbrx|databricks)\b/i, slug: 'dbrx-color', label: 'DBRX' },

  // Dolphin
  { pattern: /dolphin/i, slug: 'dolphin', label: 'Dolphin', monochrome: true },

  // Nous Research / Hermes
  { pattern: /hermes/i, slug: 'hermesagent', label: 'Hermes', monochrome: true },
  { pattern: /nous[-_ ]?research|\bnous\b/i, slug: 'nousresearch', label: 'Nous Research', monochrome: true },

  // LLaVA / Vision / Open models
  { pattern: /llava/i, slug: 'llava-color', label: 'LLaVA' },
  { pattern: /rwkv/i, slug: 'rwkv-color', label: 'RWKV' },
  { pattern: /\b(liquid|lfm)\b/i, slug: 'liquid', label: 'Liquid', monochrome: true },
  { pattern: /\breka\b/i, slug: 'reka', label: 'Reka', monochrome: true },
  { pattern: /\b(inflection|pi[-_ ]?ai)\b/i, slug: 'inflection', label: 'Inflection', monochrome: true },
  { pattern: /sakana/i, slug: 'sakana-color', label: 'Sakana' },
  { pattern: /\b(upstage|solar[-_ ]?pro|solar[-_ ]?mini)\b/i, slug: 'upstage-color', label: 'Upstage' },
  { pattern: /\b(falcon|tii)\b/i, slug: 'tii-color', label: 'Falcon' },
  { pattern: /arcee/i, slug: 'arcee-color', label: 'Arcee' },
  { pattern: /skywork/i, slug: 'skywork-color', label: 'Skywork' },
  { pattern: /sensenova|sensechat/i, slug: 'sensenova-color', label: 'SenseNova' },
  { pattern: /\b(baai|bge|aquila)\b/i, slug: 'baai', label: 'BAAI', monochrome: true },
  { pattern: /\b(mimo|xiaomi)\b/i, slug: 'xiaomimimo', label: 'Xiaomi MiMo', monochrome: true },
  { pattern: /longcat/i, slug: 'longcat-color', label: 'LongCat' },
  { pattern: /\bling[-_ ]?(lite|plus|flash|1t)\b/i, slug: 'ling-color', label: 'Ling' },
  { pattern: /kwaipilot|kwaikat|\bkat\b/i, slug: 'kwaipilot-color', label: 'Kwaipilot' },
  { pattern: /essential[-_ ]?ai/i, slug: 'essentialai-color', label: 'Essential AI' },
  { pattern: /\b(mercury|inception)\b/i, slug: 'inception', label: 'Inception', monochrome: true },
  { pattern: /cogito/i, slug: 'deepcogito-color', label: 'Deep Cogito' },
  { pattern: /openchat/i, slug: 'openchat-color', label: 'OpenChat' },

  // Inference & Platform brands
  { pattern: /ollama/i, slug: 'ollama', label: 'Ollama', monochrome: true },
  { pattern: /\bgroq\b/i, slug: 'groq', label: 'Groq', monochrome: true },
  { pattern: /cerebras/i, slug: 'cerebras-color', label: 'Cerebras' },
  { pattern: /sambanova/i, slug: 'sambanova-color', label: 'SambaNova' },
  { pattern: /fireworks/i, slug: 'fireworks-color', label: 'Fireworks' },
  { pattern: /together/i, slug: 'together-color', label: 'Together' },
  { pattern: /openrouter/i, slug: 'openrouter', label: 'OpenRouter', monochrome: true },
  { pattern: /deepinfra/i, slug: 'deepinfra-color', label: 'DeepInfra' },
  { pattern: /venice/i, slug: 'venice-color', label: 'Venice' },

  // Media / Coding agents
  { pattern: /midjourney/i, slug: 'midjourney', label: 'Midjourney', monochrome: true },
  { pattern: /\bflux\b/i, slug: 'flux', label: 'FLUX', monochrome: true },
  { pattern: /stability|stable[-_ ]?diffusion/i, slug: 'stability-color', label: 'Stability' },
  { pattern: /kling/i, slug: 'kling-color', label: 'Kling' },
  { pattern: /runway/i, slug: 'runway', label: 'Runway', monochrome: true },
  { pattern: /manus/i, slug: 'manus', label: 'Manus', monochrome: true },
  { pattern: /devin/i, slug: 'devin-color', label: 'Devin' },
  { pattern: /\bcursor\b/i, slug: 'cursor', label: 'Cursor', monochrome: true },
  { pattern: /windsurf/i, slug: 'windsurf', label: 'Windsurf', monochrome: true },
  { pattern: /replit/i, slug: 'replit-color', label: 'Replit' },
  { pattern: /\bpoe\b/i, slug: 'poe-color', label: 'Poe' },

  // Broad company fallbacks
  { pattern: /\bgoogle\b/i, slug: 'google-color', label: 'Google' },
  { pattern: /\balibaba\b/i, slug: 'alibaba-color', label: 'Alibaba' },
  { pattern: /\bmeta\b/i, slug: 'meta-color', label: 'Meta' },
  { pattern: /\bapple\b/i, slug: 'apple', label: 'Apple', monochrome: true },
];

export function matchModelLogo(name?: string | null): ModelLogoMatch | null {
  if (!name || typeof name !== 'string') return null;
  const trimmed = name.trim();
  if (!trimmed) return null;

  for (const rule of MODEL_LOGO_RULES) {
    if (rule.pattern.test(trimmed)) {
      return {
        slug: rule.slug,
        src: `/model-logos/${rule.slug}.svg`,
        label: rule.label,
        monochrome: Boolean(rule.monochrome),
      };
    }
  }
  return null;
}

export const SUPPORTED_MODEL_LOGO_COUNT = MODEL_LOGO_RULES.length;
