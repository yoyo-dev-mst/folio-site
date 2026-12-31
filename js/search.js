// Smart search query parser: free text plus typed filters
// e.g. `type:image tag:work size:>1mb "annual report" #tax`
const CATEGORY_ALIASES = {
  image: 'image', images: 'image', img: 'image', picture: 'image', pictures: 'image',
  pdf: 'pdf', pdfs: 'pdf',
  text: 'text', docs: 'text', doc: 'text', document: 'text', documents: 'text',
  code: 'code', audio: 'audio', video: 'video', archive: 'archive'
};

const UNIT_BYTES = {
  b: 1, byte: 1, bytes: 1,
  k: 1024, kb: 1024, kib: 1024,
  m: 1024 ** 2, mb: 1024 ** 2, mib: 1024 ** 2,
  g: 1024 ** 3, gb: 1024 ** 3, gib: 1024 ** 3
};

export function parseSizeValue(raw) {
  const match = String(raw || '').trim().toLowerCase().match(/^([<>]=?)?\s*(\d+(?:\.\d+)?)\s*([a-z]*)$/);
  if (!match) return null;
  const op = match[1] || '>=';
  const num = parseFloat(match[2]);
  const unit = UNIT_BYTES[match[3] || 'b'];
  if (!Number.isFinite(num) || !unit) return null;
  const bytes = Math.round(num * unit);
  if (op === '>') return { minSize: bytes + 1 };
  if (op === '>=') return { minSize: bytes };
  if (op === '<') return { maxSize: Math.max(0, bytes - 1) };
  return { maxSize: bytes };
}

function readToken(input, start) {
  let i = start;
  let value = '';
  let quote = '';
  while (i < input.length) {
    const ch = input[i];
    if (quote) {
      if (ch === quote) { quote = ''; i++; continue; }
      value += ch;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; i++; continue; }
    if (/\s/.test(ch)) break;
    if (ch === ':' && value === '') {
      // keep colon in key:value tokens
      value += ch; i++; continue;
    }
    value += ch;
    i++;
  }
  return { value, end: i };
}

function parseQuotedValue(input, start) {
  // start points right after the colon; supports "quoted value" or a bare word
  let i = start;
  while (i < input.length && /\s/.test(input[i])) i++;
  if (input[i] === '"' || input[i] === "'") {
    const quote = input[i++];
    let value = '';
    while (i < input.length && input[i] !== quote) value += input[i++];
    if (input[i] === quote) i++;
    return { value, end: i };
  }
  const tok = readToken(input, i);
  return { value: tok.value, end: tok.end };
}

export function parseSearchQuery(raw = '') {
  const input = String(raw || '');
  const result = {
    text: '', category: null, ext: null, tag: null, starred: null,
    folder: null, minSize: null, maxSize: null, tokens: []
  };
  const textParts = [];

  const addToken = (key, value, rawText) => {
    result.tokens.push({ key, value, raw: rawText });
  };

  let i = 0;
  while (i < input.length) {
    while (i < input.length && /\s/.test(input[i])) i++;
    if (i >= input.length) break;
    const start = i;

    // Quoted free-text phrase
    if (input[i] === '"' || input[i] === "'") {
      const quote = input[i++];
      let phrase = '';
      while (i < input.length && input[i] !== quote) phrase += input[i++];
      if (input[i] === quote) i++;
      if (phrase.trim()) textParts.push(phrase.trim());
      continue;
    }

    // #tag shorthand
    if (input[i] === '#') {
      const tok = readToken(input, i + 1);
      if (tok.value) {
        result.tag = tok.value.toLowerCase();
        addToken('tag', result.tag, input.slice(start, tok.end));
      }
      i = tok.end;
      continue;
    }

    // Read a bare word (stop at whitespace), then inspect key:value
    let wordEnd = i;
    while (wordEnd < input.length && !/\s/.test(input[wordEnd])) wordEnd++;
    const word = input.slice(i, wordEnd);
    const colon = word.indexOf(':');

    if (colon > 0) {
      const key = word.slice(0, colon).toLowerCase();
      const inlineValue = word.slice(colon + 1);
      const hasInlineQuote = inlineValue.startsWith('"') || inlineValue.startsWith("'");
      let value = inlineValue;
      let end = wordEnd;
      if (!inlineValue || hasInlineQuote) {
        if (hasInlineQuote) {
          const q = inlineValue[0];
          let j = colon + 1;
          // re-scan from the quote to support spaces in quoted values
          i = start;
          const parsed = parseQuotedValue(input, start + colon + 1);
          value = parsed.value;
          end = parsed.end;
          if (!value && q) value = '';
        } else {
          const parsed = parseQuotedValue(input, wordEnd);
          value = parsed.value;
          end = parsed.end;
        }
      }
      const rawText = input.slice(start, end);
      const lowerVal = value.toLowerCase();

      if (key === 'type' || key === 'cat' || key === 'category') {
        const cat = CATEGORY_ALIASES[lowerVal];
        if (cat) {
          result.category = cat;
          addToken('type', cat, rawText);
          i = end;
          continue;
        }
      } else if (key === 'ext' && lowerVal) {
        const ext = lowerVal.replace(/^\*?\./, '').replace(/^\./, '');
        if (ext) {
          result.ext = ext;
          addToken('ext', ext, rawText);
          i = end;
          continue;
        }
      } else if (key === 'tag' && lowerVal) {
        result.tag = lowerVal.replace(/^#/, '');
        addToken('tag', result.tag, rawText);
        i = end;
        continue;
      } else if (key === 'star' || key === 'starred') {
        if (['true', '1', 'yes', 'on'].includes(lowerVal)) {
          result.starred = true;
          addToken('star', true, rawText);
          i = end;
          continue;
        }
        if (['false', '0', 'no', 'off'].includes(lowerVal)) {
          result.starred = false;
          addToken('star', false, rawText);
          i = end;
          continue;
        }
      } else if (key === 'is' && lowerVal === 'starred') {
        result.starred = true;
        addToken('star', true, rawText);
        i = end;
        continue;
      } else if (key === 'folder' && value) {
        result.folder = value.toLowerCase();
        addToken('folder', result.folder, rawText);
        i = end;
        continue;
      } else if (key === 'size') {
        const op = value.match(/^[<>]=?/);
        const parsedSize = op ? parseSizeValue(value) : parseSizeValue(`>=${value}`);
        if (parsedSize) {
          if (parsedSize.minSize !== undefined) result.minSize = parsedSize.minSize;
          if (parsedSize.maxSize !== undefined) result.maxSize = parsedSize.maxSize;
          addToken('size', value, rawText);
          i = end;
          continue;
        }
      }
    }

    // Unknown token: keep as free text (supports URLs, times, plain words)
    textParts.push(word);
    i = wordEnd;
  }

  result.text = textParts.join(' ').trim().toLowerCase();
  return result;
}
