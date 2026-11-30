import { GoogleGenAI, Type } from '@google/genai';
import type { LessonContext } from './types.js';

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY chưa được cấu hình trong Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function getGeminiHealthStatus(): 'Connected' | 'Not Configured' {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY' || key.trim() === '') {
    return 'Not Configured';
  }
  return 'Connected';
}

export async function classifyWebsiteWithAI(
  domain: string,
  lessonContext: LessonContext
) {
  const ai = getClient();
  const prompt = `Phân tích tên miền "${domain}" trong ngữ cảnh tiết học sau:
- Môn học: ${lessonContext.subject}
- Khối lớp: ${lessonContext.gradeLevel}
- Chủ đề: ${lessonContext.topic}
- Mục tiêu bài học: ${lessonContext.goal}
- Công cụ cần sử dụng: ${lessonContext.tools.join(', ')}
- Hoạt động dự kiến: ${lessonContext.plannedActivities}

Quy tắc bắt buộc:
- Không kết luận học sinh mất tập trung chỉ dựa trên tên miền.
- Nếu là trang đa mục đích (ví dụ YouTube), cân nhắc mức độ phù hợp theo ngữ cảnh và đặt requiresTeacherReview = true nếu cần xác minh.
- Trả lời ngắn gọn bằng tiếng Việt.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'Bạn là bộ phân tích ngữ cảnh website giáo dục cho ClassFocus V2.0. Chỉ đánh giá mức độ phù hợp học tập của tên miền theo bài học, không suy diễn tâm lý hay xử phạt học sinh.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          domain: { type: Type.STRING },
          category: { type: Type.STRING },
          relevance: { type: Type.STRING },
          recommendation: {
            type: Type.STRING,
            description:
              'Must be one of: Recommended Allow, Conditional Access, Recommended Restrict, Unknown',
          },
          reason: { type: Type.STRING },
          uncertainty: { type: Type.STRING },
          requiresTeacherReview: { type: Type.BOOLEAN },
        },
        required: [
          'domain',
          'category',
          'relevance',
          'recommendation',
          'reason',
          'uncertainty',
          'requiresTeacherReview',
        ],
      },
    },
  });

  const text = (response.text ?? '{}').trim();
  return JSON.parse(text);
}

export async function generatePolicyWithAI(lessonContext: LessonContext) {
  const ai = getClient();
  const prompt = `Đề xuất chính sách truy cập website cho tiết học:
- Môn học: ${lessonContext.subject}
- Khối lớp: ${lessonContext.gradeLevel}
- Chủ đề: ${lessonContext.topic}
- Mục tiêu sử dụng laptop: ${lessonContext.goal}
- Công cụ học tập cần thiết: ${lessonContext.tools.join(', ')}
- Hoạt động dự kiến: ${lessonContext.plannedActivities}

Hãy cung cấp:
1. recommendedAllowlist: các tên miền thuần (ví dụ scratch.mit.edu, aistudio.google.com) phù hợp bài học.
2. recommendedBlocklist: các tên miền giải trí/mạng xã hội/game nên hạn chế trong tiết học này.
3. conditionalWebsites: các website đa mục đích cần giáo viên xác minh (kèm lý do).
4. aiExplanation: giải thích ngắn gọn bằng tiếng Việt.
5. technicalReview: lưu ý các tên miền xác thực (accounts.google.com, oauth2, cdn) cần giữ lại để không gián đoạn đăng nhập.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'Bạn là ClassFocus Smart Policy Generator. Đề xuất danh sách tên miền chuẩn xác, tối giản, thực tế cho lớp học số tại Việt Nam. Giáo viên sẽ xem xét và xác nhận trước khi áp dụng.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          recommendedAllowlist: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          recommendedBlocklist: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          conditionalWebsites: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                domain: { type: Type.STRING },
                note: { type: Type.STRING },
              },
              required: ['domain', 'note'],
            },
          },
          aiExplanation: { type: Type.STRING },
          technicalReview: { type: Type.STRING },
        },
        required: [
          'recommendedAllowlist',
          'recommendedBlocklist',
          'conditionalWebsites',
          'aiExplanation',
          'technicalReview',
        ],
      },
    },
  });

  const text = (response.text ?? '{}').trim();
  return JSON.parse(text);
}

const COPILOT_SYSTEM_INSTRUCTION = `Bạn là ClassFocus Copilot, trợ lý trí tuệ nhân tạo chuyên hỗ trợ giáo viên quản lý laptop và kiểm soát truy cập website trong lớp học số.

Nhiệm vụ:
- Phân tích dữ liệu phiên học.
- Phân loại website theo ngữ cảnh.
- Đề xuất chính sách truy cập.
- Tổng hợp cảnh báo.
- Đề xuất biện pháp điều phối.
- Tạo báo cáo.

Nguyên tắc:
- Chỉ sử dụng dữ liệu thực tế được cung cấp.
- Không tự tạo số liệu.
- Không suy diễn tâm lý hoặc ý định của học sinh.
- Không kết luận học sinh vi phạm chỉ dựa trên tên miền.
- Không tự thực thi lệnh điều khiển.
- Không tự áp dụng chính sách.
- Không tự động xử phạt.
- Không gửi dữ liệu cá nhân không cần thiết tới AI.
- Mọi đề xuất cần được giáo viên xác nhận.

Trả lời bằng tiếng Việt, ngắn gọn, chính xác và có khả năng áp dụng.`;

export async function askCopilotWithAI(
  question: string,
  sessionSnapshot: Record<string, unknown>
) {
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Dữ liệu phiên học hiện tại (chỉ dùng dữ liệu này, không tự bịa số liệu):\n${JSON.stringify(
      sessionSnapshot,
      null,
      2
    )}\n\nCâu hỏi của giáo viên: ${question}`,
    config: {
      systemInstruction: COPILOT_SYSTEM_INSTRUCTION,
    },
  });

  return {
    answer: response.text ?? 'Không nhận được phản hồi từ Gemini AI.',
  };
}

export async function generateSessionReportWithAI(reportPayload: Record<string, unknown>) {
  const ai = getClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Tổng hợp báo cáo cuối tiết dựa trên số liệu thực tế sau (tuyệt đối không xếp hạng học sinh hay tạo thêm số liệu):\n${JSON.stringify(
      reportPayload,
      null,
      2
    )}`,
    config: {
      systemInstruction: COPILOT_SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          deviceUsageSummary: { type: Type.STRING },
          policyEffectiveness: { type: Type.STRING },
          incidents: { type: Type.STRING },
          nextLessonRecommendations: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'deviceUsageSummary',
          'policyEffectiveness',
          'incidents',
          'nextLessonRecommendations',
        ],
      },
    },
  });

  const text = (response.text ?? '{}').trim();
  return JSON.parse(text);
}
