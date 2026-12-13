/**
 * Every fixed sentence the teacher voice says, in one place so the audio list stays complete.
 * Short, simple, one idea each.
 *
 * The voice is a Southern (Nam Bộ) woman teacher talking to a small child: she says "con" and "cô", ends sentences with
 * "nghen" / "nè" / "ta", and uses Southern words ("tới" for "đến", "kế tiếp" for "tiếp theo", "với" for "và"). The prompts that name a
 * sound, rhyme or tone stay neutral on purpose. Changing a text here changes its clip key (see audioKey), so the
 * new line is read by the device voice until the clips are regenerated (workflow "Teacher voice").
 */
export const PHRASES = {
  praise: ['Giỏi quá!', 'Đúng rồi nè!', 'Tuyệt vời luôn!', 'Hay quá ta!', 'Giỏi dữ vậy!'],
  tryAgain: ['Con thử lại nghen!', 'Gần đúng rồi, thử lại nghen!'],
  tapToHear: 'Chạm vào hình để nghe nghen.',
  next: 'Mình làm tiếp nghen!',
  findAll: 'Tìm tất cả nghen!',
  spellIt: 'Chạm từng ô theo thứ tự nghen.',
  readWord: 'Đọc chữ rồi chọn hình đúng nghen.',
  readAloud: 'Con đọc to nghen!',
  hearWord: 'Nghe rồi chọn hình đúng nghen.',
  traceIt: 'Tô theo chữ nghen.',
  traceGood: 'Con tô đẹp quá!',
  storyListen: 'Nghe cô kể chuyện nghen.',
  storyOrder: 'Chạm các hình theo thứ tự câu chuyện nghen.',
  combine: 'Chọn một chữ ở hàng, một chữ ở cột nghen.',
  notYet: 'Chưa tới lượt bài này nè.',
  lessonDone: 'Con lau xong một mảnh bùn rồi nè!',
  worldDone: 'Chiếc xe sạch bóng rồi nè! Con giỏi quá trời!',
  welcome: 'Chào con! Cô với con cùng lau xe nghen!',
  nextTruck: 'Mình đi lau chiếc xe kế tiếp nghen!',
  findLetter: (letters: string[]) => `Tìm chữ ${letters.join(', chữ ')}.`,
  whichRhyme: (name: string) => `Tiếng nào có vần ${name}?`,
  findCapital: (name: string) => `Chữ hoa của chữ ${name} là chữ nào?`,
  whichSound: (name: string) => `Tiếng nào có âm ${name}?`,
  whichTone: (name: string) => `Tiếng nào có thanh ${name}?`,
} as const;

export const ALL_FIXED_PHRASES: string[] = [
  ...PHRASES.praise,
  ...PHRASES.tryAgain,
  PHRASES.tapToHear,
  PHRASES.next,
  PHRASES.findAll,
  PHRASES.spellIt,
  PHRASES.readWord,
  PHRASES.readAloud,
  PHRASES.hearWord,
  PHRASES.traceIt,
  PHRASES.traceGood,
  PHRASES.storyListen,
  PHRASES.storyOrder,
  PHRASES.combine,
  PHRASES.notYet,
  PHRASES.lessonDone,
  PHRASES.worldDone,
  PHRASES.welcome,
  PHRASES.nextTruck,
];
