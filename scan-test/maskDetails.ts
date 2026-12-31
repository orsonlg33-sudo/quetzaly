/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const HIDDEN = '[hidden]';

const PERSON_LABEL =
  /^(.*?(?<!\p{L})(?:cliente|nombre|name|customer|raz[oó]n social|(?:le )?atendi[oó]|cajer[oa]|mesero|vendedor|direcci[oó]n|domicilio)(?!\p{L})(?:\s+(?:por|del cliente))?\s*[:.]?)(.*)$/iu;
const TAX_LABEL = /\b(N\.?I\.?T\.?|R\.?F\.?C\.?|CURP|CUI|DPI)(\s*[:.]?\s*)[A-Z0-9Ñ&][A-Z0-9Ñ&/-]*/gi;
const RFC = /\b[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}\b/gi;
const EMAIL = /\S+@\S+/g;
const UUID = /\b[0-9A-F]{8}(?:-[0-9A-F]{4,12}){2,4}\b/gi;
const STARRED_CARD = /[*•xX#]{2,}[\s*•xX#-]*\d{3,4}\b/g;
const LABELLED_CARD = /\b(tarjeta|card|visa|master\s?card|amex|cuenta|terminaci[oó]n)([^\d$Q]{0,12})\d{4}(?!\d|[.,]\d)/gi;
const LONG_NUMBER = /\d(?:[ -]?\d){7,}/g;
const DATE = /(?<![\d-])(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{4}-\d{2}-\d{2})(?![\d-])/;

/**
 * Hides card, tax and phone numbers, emails and labelled names in receipt text,
 * keeping dates and prices. It works on patterns, so it can miss things: the
 * user still reviews the text before sharing it.
 */
export function maskDetails(text: string): string {
  let hideNext = false;
  return text
    .split('\n')
    .map((line) => {
      if (hideNext && line.trim()) {
        hideNext = false;
        return HIDDEN;
      }
      const person = line.match(PERSON_LABEL);
      if (person) {
        // A label alone on its line usually has the name on the next one
        if (!person[2].trim()) hideNext = true;
        return person[2].trim() ? `${person[1]} ${HIDDEN}` : line;
      }
      const masked = line
        .replace(EMAIL, HIDDEN)
        .replace(UUID, HIDDEN)
        .replace(TAX_LABEL, `$1$2${HIDDEN}`)
        .replace(RFC, HIDDEN)
        .replace(STARRED_CARD, HIDDEN)
        .replace(LABELLED_CARD, `$1$2${HIDDEN}`);
      return masked
        .split(DATE)
        .map((part, i) => (i % 2 === 1 ? part : part.replace(LONG_NUMBER, HIDDEN)))
        .join('');
    })
    .join('\n');
}
