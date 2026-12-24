// Reading an .xlsx spreadsheet with Node alone, for the TOCFL word list
// (build-word-lists.js, build-parts-of-speech.js).

import zlib from 'node:zlib';

// Reads a zip file (an .xlsx spreadsheet is one too) without any library.
// A zip ends with a table of contents; each entry there says where a file's
// data starts and how it is packed. Returns [{ name, read() }].
export function filesInZip(buffer) {
  // The table's own position is in the last record of the file, which
  // starts with the bytes "PK" 5 6.
  const end = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buffer.readUInt16LE(end + 10);
  let at = buffer.readUInt32LE(end + 16);
  const files = [];
  for (let index = 0; index < count; index++) {
    const method = buffer.readUInt16LE(at + 10);
    const packedSize = buffer.readUInt32LE(at + 20);
    const nameLength = buffer.readUInt16LE(at + 28);
    const extraLength = buffer.readUInt16LE(at + 30);
    const commentLength = buffer.readUInt16LE(at + 32);
    const start = buffer.readUInt32LE(at + 42);
    const name = buffer.toString('utf8', at + 46, at + 46 + nameLength);
    files.push({
      name,
      read() {
        // The file's own header comes first, with a name and extras of its own.
        const dataStart = start + 30 + buffer.readUInt16LE(start + 26) + buffer.readUInt16LE(start + 28);
        const packed = buffer.subarray(dataStart, dataStart + packedSize);
        // Method 8 is "deflate" compression; 0 is stored as it is.
        return method === 8 ? zlib.inflateRawSync(packed) : packed;
      },
    });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

// Reads the sheets of a spreadsheet: [{ name, rows }], each row a list of the
// texts in its cells. An .xlsx file keeps every text once, in one shared
// list, and the cells refer to them by number.
export function sheetsOf(xlsx) {
  const files = new Map(filesInZip(xlsx).map((file) => [file.name, file]));
  const xml = (name) => files.get(name).read().toString('utf8');
  const unescape = (text) =>
    text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const texts = [...xml('xl/sharedStrings.xml').matchAll(/<si>(.*?)<\/si>/gs)].map((item) =>
    unescape([...item[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((part) => part[1]).join('')),
  );
  // workbook.xml lists the sheets by name; its "rels" file says which file each is.
  const targets = new Map(
    [...xml('xl/_rels/workbook.xml.rels').matchAll(/<Relationship [^>]*>/g)].map((tag) => [
      tag[0].match(/Id="([^"]+)"/)[1],
      tag[0].match(/Target="([^"]+)"/)[1],
    ]),
  );
  return [...xml('xl/workbook.xml').matchAll(/<sheet [^>]*>/g)].map((tag) => {
    const name = unescape(tag[0].match(/name="([^"]+)"/)[1]);
    const sheet = xml(`xl/${targets.get(tag[0].match(/r:id="([^"]+)"/)[1])}`);
    const rows = [...sheet.matchAll(/<row [^>]*>(.*?)<\/row>/gs)].map((row) =>
      [...row[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)].map(([, , attributes, inside]) => {
        const value = (inside || '').match(/<v>([^<]*)<\/v>/);
        if (!value) {
          return '';
        }
        return attributes.includes('t="s"') ? texts[Number(value[1])] : value[1];
      }),
    );
    return { name, rows };
  });
}
