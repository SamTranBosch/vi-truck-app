import { describe, expect, it } from 'vitest';
import { MAX_REPORTED, parseReport, reportUrl, REPORT_TITLE } from './report';

const VOICES = ['nam-a', 'bac-b'];
const body = (url: string) => new URL(url).searchParams.get('body')!;

describe('sound report', () => {
  it('what the app writes is what the workflow reads', () => {
    const url = reportUrl({ voice: 'nam-a', words: ['dê', 'vờ'] });
    expect(new URL(url).searchParams.get('title')).toMatch(REPORT_TITLE);
    expect(parseReport(body(url), VOICES, ['dê', 'vờ', 'ca'])).toEqual({ voice: 'nam-a', words: ['dê', 'vờ'] });
    expect(parseReport(body(url).replace(/\n/g, '\r\n'), VOICES, ['dê', 'vờ'])?.words).toEqual(['dê', 'vờ']);
  });
  it('drops everything the app does not have', () => {
    expect(parseReport('voice: nam-a\nwords: dê, $(rm -rf /), dê', VOICES, ['dê'])).toEqual({ voice: 'nam-a', words: ['dê'] });
    expect(parseReport('voice: ../x\nwords: dê', VOICES, ['dê'])).toBeNull();
    expect(parseReport('hello', VOICES, ['dê'])).toBeNull();
  });
  it('has a limit', () => {
    const many = Array.from({ length: 60 }, (_, i) => `a${i}`);
    expect(parseReport(`voice: nam-a\nwords: ${many.join(',')}`, VOICES, many)?.words).toHaveLength(MAX_REPORTED);
  });
});
