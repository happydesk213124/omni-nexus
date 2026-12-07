/**
 * 모델 설정 › Omni용으로 변환: an exported ComfyUI workflow given Omni's markers and a WebP save node.
 * The links decide what they can; then the model is always asked, the guide beside the workflow, for what they left
 * open and for what only a reader of the graph can tell. A model that is not set or fails costs nothing but its part:
 * what the rules placed still stands, and why it gave nothing is said.
 */
import { getConfig } from './context';
import { callLlm } from '../providers/llm/client';
import { normalizeComfyWorkflowJsonText } from '../providers/comfy/client';
import { parseLlmJson } from '../providers/tts/translation';
import { applyConvertEdits, convertComfyWorkflow, convertMessages, type ConvertWorkflow } from '../domain/comfy/omni-convert';

export interface ComfyConversion {
  text: string;
  /** One line a change: the rules' first, then the model's (the last `fromModel`). */
  changes: string[];
  fromModel: number;
  asked: boolean;
  /** Why the model gave nothing, when it could not be asked. */
  failed: string;
  /** What neither placed (부정 프롬프트, 크기, 시드): the workflow's own value is used there. */
  left: string[];
}

/** `asking` is called once the rules are done, before the model is asked (the wait is the model's). */
export async function convertComfyWorkflowForOmni(raw: string, asking?: () => void | Promise<void>): Promise<ComfyConversion> {
  if (!String(raw || '').trim()) throw new Error('먼저 ComfyUI에서 내보낸 API JSON을 붙여넣어 주세요.');
  let parsed: unknown;
  try { parsed = JSON.parse(normalizeComfyWorkflowJsonText(raw)); } catch (error) { throw new Error(`JSON을 읽지 못했습니다: ${String((error as Error)?.message || error).slice(0, 120)}`); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('API 포맷(노드 ID → 노드) JSON이 아닙니다.');
  if ((parsed as { nodes?: unknown }).nodes && (parsed as { links?: unknown }).links) throw new Error("UI 저장 포맷 워크플로입니다. ComfyUI에서 'Export (API)'로 내보낸 JSON을 넣어 주세요.");
  let result = convertComfyWorkflow(parsed as ConvertWorkflow), asked = false, failed = '';
  const byRule = result.changes.length;
  await asking?.();
  try { result = applyConvertEdits(result, parseLlmJson(await callLlm(getConfig().llm, convertMessages(result.workflow, result.missing)))); asked = true; }
  catch (error) { failed = String((error as Error)?.message || error).slice(0, 140); }
  if (result.missing.includes('pos')) throw new Error(`긍정 프롬프트가 들어갈 칸을 찾지 못했습니다. 프롬프트 글자 칸에 [[pos]]를 직접 넣어 주세요.${asked ? '' : ` (모델 호출 실패: ${failed})`}`);
  const names: Record<string, string> = { neg: '부정 프롬프트', width: '크기', height: '크기', seed: '시드' };
  const left = [...new Set(result.missing.map(marker => names[marker]).filter(Boolean))];
  return { text: JSON.stringify(result.workflow, null, 2), changes: result.changes, fromModel: result.changes.length - byRule, asked, failed, left };
}
