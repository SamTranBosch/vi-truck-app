import { describe, expect, it } from 'vitest';
import { collectSpeech } from '../content/speech';
import { ALL_LESSONS } from '../content/worlds';
import { parseReport, reportLink, REPORT_TITLE } from './report';

const VOICES = ['nam-a', 'bac-b'];
const body = (url: string) => new URL(url).searchParams.get('body')!;

describe('sound report', () => {
  it('what the app writes is what the workflow reads', () => {
    const { url, whole } = reportLink('nam-a', ['dê', 'vờ']);
    expect(whole).toBe(false);
    expect(new URL(url).searchParams.get('title')).toMatch(REPORT_TITLE);
    expect(parseReport(body(url), VOICES, ['dê', 'vờ', 'ca'])).toEqual({ voice: 'nam-a', words: ['dê', 'vờ'] });
    expect(parseReport(body(url).replace(/\n/g, '\r\n'), VOICES, ['dê', 'vờ'])?.words).toEqual(['dê', 'vờ']);
  });
  it('drops everything the app does not have', () => {
    expect(parseReport('voice: nam-a\nwords: dê, $(rm -rf /), dê', VOICES, ['dê'])).toEqual({ voice: 'nam-a', words: ['dê'] });
    expect(parseReport('voice: ../x\nwords: dê', VOICES, ['dê'])).toBeNull();
    expect(parseReport('voice: ../x\nwords: all', VOICES, ['dê'])).toBeNull();
    expect(parseReport('hello', VOICES, ['dê'])).toBeNull();
  });
  it('no marked word is left out: when they do not fit in a link, the whole voice is checked', () => {
    const words = collectSpeech(ALL_LESSONS).filter((t) => t.split(' ').length <= 2 && !/[.!?,]/.test(t));
    const hundred = reportLink('nam-a', words.slice(0, 100));
    expect(hundred.whole).toBe(false);
    expect(parseReport(body(hundred.url), VOICES, words)?.words).toHaveLength(100);
    const many = reportLink('nam-a', words.slice(0, 565));
    expect(many.whole).toBe(true);
    expect(many.url.length).toBeLessThan(6000);
    expect(new URL(many.url).searchParams.get('title')).toContain('565');
    expect(parseReport(body(many.url), VOICES, words)).toEqual({ voice: 'nam-a', words: 'all' });
  });
});
