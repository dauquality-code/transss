import type { QuizSlide } from '../types';

export const QUIZ_SLIDES: QuizSlide[] = [
  {
    id: 'math-01',
    subject: 'Toán học 12',
    examTitle: 'Đề thi thử THPT Quốc Gia — Đề số 04',
    questionNumber: 12,
    questionText:
      'Cho hàm số y = x³ - 3x² + 2. Giá trị cực tiểu của hàm số đã cho bằng bao nhiêu?',
    options: [
      { key: 'A', text: 'y_CT = 2' },
      { key: 'B', text: 'y_CT = -2' },
      { key: 'C', text: 'y_CT = 0' },
      { key: 'D', text: 'y_CT = -4' },
    ],
    hintAnswer: 'B',
  },
  {
    id: 'phys-02',
    subject: 'Vật lý 12',
    examTitle: 'Kiểm tra 45 phút — Dao động cơ học',
    questionNumber: 7,
    questionText:
      'Một con lắc đơn có chiều dài l = 1 m dao động điều hòa tại nơi có gia tốc trọng trường g = π² m/s². Chu kì dao động của con lắc là:',
    options: [
      { key: 'A', text: 'T = 0,5 s' },
      { key: 'B', text: 'T = 1,0 s' },
      { key: 'C', text: 'T = 2,0 s' },
      { key: 'D', text: 'T = 4,0 s' },
    ],
    hintAnswer: 'C',
  },
  {
    id: 'chem-03',
    subject: 'Hóa học 12',
    examTitle: 'Ôn tập Este - Lipit',
    questionNumber: 15,
    questionText:
      'Thủy phân hoàn toàn este CH₃COOC₂H₅ trong dung dịch NaOH đun nóng thu được muối có công thức là:',
    options: [
      { key: 'A', text: 'CH₃COONa' },
      { key: 'B', text: 'C₂H₅COONa' },
      { key: 'C', text: 'HCOONa' },
      { key: 'D', text: 'C₂H₅ONa' },
    ],
    hintAnswer: 'A',
  },
  {
    id: 'eng-04',
    subject: 'Tiếng Anh',
    examTitle: 'Mock Test — Grammar & Usage',
    questionNumber: 23,
    questionText:
      'If she _____ harder for the entrance examination last semester, she would have passed with distinction.',
    options: [
      { key: 'A', text: 'studied' },
      { key: 'B', text: 'studies' },
      { key: 'C', text: 'would study' },
      { key: 'D', text: 'had studied' },
    ],
    hintAnswer: 'D',
  },
  {
    id: 'hist-05',
    subject: 'Lịch sử 12',
    examTitle: 'Trắc nghiệm Lịch sử Việt Nam',
    questionNumber: 31,
    questionText:
      'Chiến dịch Điện Biên Phủ năm 1954 của quân và dân Việt Nam giành thắng lợi hoàn toàn vào ngày tháng nào?',
    options: [
      { key: 'A', text: 'Ngày 13 tháng 3 năm 1954' },
      { key: 'B', text: 'Ngày 7 tháng 5 năm 1954' },
      { key: 'C', text: 'Ngày 21 tháng 7 năm 1954' },
      { key: 'D', text: 'Ngày 10 tháng 10 năm 1954' },
    ],
    hintAnswer: 'B',
  },
];

export const PROMPT_PRESETS: Array<{
  id: string;
  label: string;
  prompt: string;
}> = [
  {
    id: 'short-abcd',
    label: 'Chỉ A, B, C, D',
    prompt:
      'Chỉ trả về đáp án A, B, C, D tương ứng với câu hỏi trong ảnh. Không giải thích gì thêm.',
  },
  {
    id: 'multi-numbered',
    label: 'Nhiều câu (1.A 2.C)',
    prompt:
      'Đọc tất cả câu hỏi trắc nghiệm trong các ảnh theo thứ tự. Chỉ trả về dạng "Câu 1: A | Câu 2: C" thật ngắn gọn, không giải thích.',
  },
  {
    id: 'true-false',
    label: 'Đúng / Sai',
    prompt:
      'Xác định từng mệnh đề trong ảnh là Đúng hay Sai. Chỉ trả về dạng ngắn gọn ví dụ: "a) Đúng, b) Sai, c) Đúng, d) Sai". Không giải thích.',
  },
  {
    id: 'one-line-reason',
    label: 'Đáp án + 1 dòng giải thích',
    prompt:
      'Trả về đáp án đúng (A, B, C hoặc D) ở dòng đầu tiên, kèm tối đa 1 câu giải thích cực ngắn ở dòng thứ hai.',
  },
];

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(' ');
  let line = '';
  let currentY = y;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

/**
 * Renders the current simulated Android quiz screen onto an offscreen HTML5 Canvas
 * and exports a real PNG image (dataUrl + raw base64) so Gemini Vision reads genuine pixels.
 */
export function renderQuizSlideToPng(slide: QuizSlide): {
  dataUrl: string;
  base64: string;
  mimeType: 'image/jpeg';
  sizeBytes: number;
} {
  const width = 540;
  const height = 810;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    throw new Error('Không thể khởi tạo canvas chụp màn hình.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(0, 0, width, 96);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(0, 95, width, 2);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(slide.subject, 32, 44);

  ctx.fillStyle = '#475569';
  ctx.font = '17px sans-serif';
  ctx.fillText(slide.examTitle, 32, 74);

  ctx.fillStyle = '#2563EB';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`Câu ${slide.questionNumber}:`, 32, 146);

  ctx.fillStyle = '#0F172A';
  ctx.font = '600 22px sans-serif';
  let cursorY = wrapCanvasText(ctx, slide.questionText, 32, 184, width - 64, 34);
  cursorY += 24;

  for (const opt of slide.options) {
    const cardHeight = 72;
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.roundRect(32, cursorY, width - 64, cardHeight, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText(`${opt.key}.`, 54, cursorY + 44);

    ctx.fillStyle = '#0F172A';
    ctx.font = '500 21px sans-serif';
    ctx.fillText(opt.text, 92, cursorY + 44);

    cursorY += cardHeight + 14;
  }

  const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
  const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
  const sizeBytes = Math.round((base64.length * 3) / 4);

  return { dataUrl, base64, mimeType: 'image/jpeg', sizeBytes };
}
