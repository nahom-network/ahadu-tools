//! Ahadu Tools — MOBI parsing core (WebAssembly-ready, no external crates).
//!
//! What it does:
//!   * reads the PalmDB record table
//!   * parses the MOBI/PalmDOC headers and EXTH metadata
//!   * strips MOBI trailing data entries and multibyte overlap bytes
//!   * decompresses PalmDOC (LZ77) and HUFF/CDIC records
//!   * extracts the book HTML, metadata, and embedded images
//!   * returns everything as one JSON document in linear memory
//!
//! The PDF typesetting happens in the browser after this core hands back the
//! unpacked book. Nothing in this module touches the network.

use std::fmt::Write as _;

const MAX_IMAGE_BYTES: usize = 32 * 1024 * 1024;

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let boxed = vec![0u8; len].into_boxed_slice();
    Box::into_raw(boxed) as *mut u8
}

/// Parse a MOBI held at `ptr..ptr+len`.
///
/// Returns a pointer to a freshly allocated buffer laid out as
/// `[u32 little-endian json length][json bytes]`. The caller must release it
/// with `free_result(ptr, 4 + json_length)`.
#[no_mangle]
pub unsafe extern "C" fn parse_mobi(ptr: *mut u8, len: usize) -> *mut u8 {
    let json = if ptr.is_null() || len == 0 {
        error_json("The file is empty.")
    } else {
        let input = Vec::from_raw_parts(ptr, len, len);
        match parse_book(&input) {
            Ok(book) => book.to_json(),
            Err(message) => error_json(&message),
        }
    };

    let json_bytes = json.as_bytes();
    let mut out = Vec::with_capacity(4 + json_bytes.len());
    out.extend_from_slice(&(json_bytes.len() as u32).to_le_bytes());
    out.extend_from_slice(json_bytes);
    let boxed = out.into_boxed_slice();
    Box::into_raw(boxed) as *mut u8
}

#[no_mangle]
pub unsafe extern "C" fn free_result(ptr: *mut u8, len: usize) {
    if ptr.is_null() || len == 0 {
        return;
    }
    drop(Vec::from_raw_parts(ptr, len, len));
}

#[no_mangle]
pub extern "C" fn core_version() -> u32 {
    1
}

// ---------------------------------------------------------------------------
// Data model
// ---------------------------------------------------------------------------

#[derive(Debug)]
struct ImageOut {
    index: usize,
    rec: usize,
    mime: &'static str,
    bytes: Vec<u8>,
}

#[derive(Debug)]
struct Book {
    title: String,
    author: String,
    publisher: String,
    description: String,
    isbn: String,
    language: String,
    rights: String,
    html: String,
    images: Vec<ImageOut>,
    cover_index: Option<usize>,
    format_label: String,
    compression_label: String,
    encoding_label: String,
    text_records: usize,
    warnings: Vec<String>,
}

impl Book {
    fn to_json(&self) -> String {
        let mut out = String::with_capacity(self.html.len() + 256);
        out.push_str("{\"ok\":true,\"title\":");
        push_json_str(&mut out, &self.title);
        out.push_str(",\"author\":");
        push_json_str(&mut out, &self.author);
        out.push_str(",\"publisher\":");
        push_json_str(&mut out, &self.publisher);
        out.push_str(",\"description\":");
        push_json_str(&mut out, &self.description);
        out.push_str(",\"isbn\":");
        push_json_str(&mut out, &self.isbn);
        out.push_str(",\"language\":");
        push_json_str(&mut out, &self.language);
        out.push_str(",\"rights\":");
        push_json_str(&mut out, &self.rights);
        out.push_str(",\"html\":");
        push_json_str(&mut out, &self.html);
        out.push_str(",\"coverIndex\":");
        match self.cover_index {
            Some(index) => {
                let _ = write!(out, "{index}");
            }
            None => out.push_str("null"),
        }
        out.push_str(",\"images\":[");
        for (position, image) in self.images.iter().enumerate() {
            if position > 0 {
                out.push(',');
            }
            out.push_str("{\"index\":");
            let _ = write!(out, "{}", image.index);
            out.push_str(",\"rec\":");
            let _ = write!(out, "{}", image.rec);
            out.push_str(",\"mime\":");
            push_json_str(&mut out, image.mime);
            out.push_str(",\"data\":\"");
            b64_encode_into(&image.bytes, &mut out);
            out.push_str("\"}");
        }
        out.push_str("],\"stats\":{\"format\":");
        push_json_str(&mut out, &self.format_label);
        out.push_str(",\"compression\":");
        push_json_str(&mut out, &self.compression_label);
        out.push_str(",\"encoding\":");
        push_json_str(&mut out, &self.encoding_label);
        out.push_str(",\"textRecords\":");
        let _ = write!(out, "{}", self.text_records);
        out.push_str(",\"images\":");
        let _ = write!(out, "{}", self.images.len());
        out.push_str("},\"warnings\":[");
        for (position, warning) in self.warnings.iter().enumerate() {
            if position > 0 {
                out.push(',');
            }
            push_json_str(&mut out, warning);
        }
        out.push_str("]}");
        out
    }
}

fn error_json(message: &str) -> String {
    let mut out = String::from("{\"ok\":false,\"error\":");
    push_json_str(&mut out, message);
    out.push('}');
    out
}

#[derive(Default)]
#[allow(dead_code)]
struct Exth {
    title_updated: Option<String>,
    authors: Vec<String>,
    publisher: Option<String>,
    description: Option<String>,
    isbn: Option<String>,
    subject: Option<String>,
    contributors: Vec<String>,
    rights: Option<String>,
    source: Option<String>,
    language: Option<String>,
    cover_offset: Option<u32>,
    has_fake_cover: bool,
    kf8_boundary: Option<u32>,
}

// ---------------------------------------------------------------------------
// Main parser
// ---------------------------------------------------------------------------

struct PalmDb<'a> {
    data: &'a [u8],
    offsets: Vec<usize>,
}

impl<'a> PalmDb<'a> {
    fn parse(data: &'a [u8]) -> Result<Self, String> {
        if data.len() < 78 {
            return Err("That doesn’t look like a MOBI file. Choose a .mobi or .prc book.".into());
        }
        let num_records = read_u16(data, 76).unwrap_or(0) as usize;
        if num_records == 0 || num_records > 100_000 {
            return Err("This file has an invalid PalmDB record table, so it can’t be a MOBI book.".into());
        }
        let table_end = 78usize
            .checked_add(num_records.checked_mul(8).ok_or("Invalid record table.")?)
            .ok_or("Invalid record table.")?;
        if table_end > data.len() {
            return Err("This file is truncated: its record table points past the end of the file.".into());
        }
        let mut offsets = Vec::with_capacity(num_records + 1);
        let mut previous = 0usize;
        for i in 0..num_records {
            let offset = read_u32(data, 78 + i * 8).unwrap_or(0) as usize;
            if offset < 78 || offset < previous {
                return Err("This file’s record offsets are out of order, so it isn’t a readable MOBI.".into());
            }
            offsets.push(offset);
            previous = offset;
        }
        offsets.push(data.len());
        Ok(PalmDb { data, offsets })
    }

    fn record(&self, index: usize) -> &'a [u8] {
        if index + 1 >= self.offsets.len() {
            return &[];
        }
        let start = self.offsets[index].min(self.data.len());
        let end = self.offsets[index + 1].min(self.data.len());
        if end <= start {
            &[]
        } else {
            &self.data[start..end]
        }
    }

    fn num_records(&self) -> usize {
        self.offsets.len().saturating_sub(1)
    }
}

fn parse_book(data: &[u8]) -> Result<Book, String> {
    let db = PalmDb::parse(data)?;
    let rec0 = db.record(0);
    if rec0.len() < 16 {
        return Err("This file is too short to contain a MOBI header.".into());
    }
    let compression = read_u16(rec0, 0).unwrap_or(0);
    let text_count = read_u16(rec0, 8).unwrap_or(0) as usize;
    let encryption = read_u16(rec0, 12).unwrap_or(0);
    let is_mobi = rec0.len() >= 20 && &rec0[16..20] == b"MOBI";

    let pdb_name = decode_pdb_name(&data[..32.min(data.len())]);
    let mut warnings: Vec<String> = Vec::new();

    if !is_mobi {
        return parse_palmdoc(&db, rec0, compression, text_count, encryption, pdb_name, warnings);
    }

    // Header fields are offsets from the start of the MOBI header (rec0 + 16).
    let header_len = read_u32(rec0, 20).unwrap_or(0) as usize;
    if header_len < 0x74 || 16 + header_len > rec0.len() {
        return Err("This MOBI header is incomplete or damaged.".into());
    }
    let text_encoding = read_u32(rec0, 28).unwrap_or(65001);
    let first_non_book = read_u32(rec0, 16 + 64).unwrap_or(u32::MAX) as usize;
    let name_offset = read_u32(rec0, 16 + 68).unwrap_or(0) as usize;
    let name_length = read_u32(rec0, 16 + 72).unwrap_or(0) as usize;
    let format_version = read_u32(rec0, 16 + 88).unwrap_or(6);
    let first_image = read_u32(rec0, 16 + 92).unwrap_or(u32::MAX) as usize;
    let huff_offset = read_u32(rec0, 16 + 96).unwrap_or(0) as usize;
    let huff_count = read_u32(rec0, 16 + 100).unwrap_or(0) as usize;
    let exth_flags = read_u32(rec0, 16 + 112).unwrap_or(0);
    let drm_offset = read_u32(rec0, 16 + 152).unwrap_or(0xFFFF_FFFF);
    let drm_count = read_u32(rec0, 16 + 156).unwrap_or(0);
    let first_content = read_u16(rec0, 16 + 176).unwrap_or(1) as usize;
    let extra_flags = if header_len >= 0xE4 {
        read_u32(rec0, 16 + 224).unwrap_or(0)
    } else {
        0
    };

    if encryption != 0 || (drm_count > 0 && drm_offset != 0xFFFF_FFFF) {
        return Err(
            "This book is DRM-protected, so Ahadu can’t unpack it. Only DRM-free MOBI files can be converted."
                .into(),
        );
    }

    let exth = if exth_flags & 0x40 != 0 {
        parse_exth(rec0, 16 + header_len, text_encoding)
    } else {
        Exth::default()
    };

    // Text records: start at first_content (usually 1) and stop before any
    // non-book index records or the image section.
    let text_start = if first_content >= 1 && first_content < db.num_records() {
        first_content
    } else {
        1
    };
    let mut text_end = if first_non_book > text_start
        && first_non_book <= db.num_records()
        && (first_image == u32::MAX as usize || first_non_book <= first_image)
    {
        // first_non_book_index is the canonical end of the text section.
        first_non_book
    } else if text_count > 0 {
        text_start.saturating_add(text_count)
    } else {
        db.num_records()
    };
    if first_image > text_start && first_image < text_end {
        text_end = first_image;
    }
    if let Some(boundary) = exth.kf8_boundary {
        let boundary = boundary as usize;
        if boundary > text_start && boundary < text_end {
            text_end = boundary;
        }
    }
    text_end = text_end.min(db.num_records());

    if text_end <= text_start {
        return Err("No readable text records were found in this book.".into());
    }

    let compression_label = match compression {
        1 => "None",
        2 => "PalmDOC",
        17480 => "HUFF/CDIC",
        _ => "Unknown",
    };

    let mut html_bytes: Vec<u8> = Vec::new();

    match compression {
        1 | 2 => {
            for index in text_start..text_end {
                let record = db.record(index);
                let payload_len = record.len().saturating_sub(trailing_size(record, extra_flags));
                let payload = &record[..payload_len];
                if compression == 1 {
                    html_bytes.extend_from_slice(payload);
                } else {
                    palmdoc_decompress_into(payload, &mut html_bytes)?;
                }
            }
        }
        17480 => {
            if huff_offset == 0 || huff_count == 0 || huff_offset + huff_count > db.num_records() {
                return Err("This HUFF/CDIC book is missing its decompression tables.".into());
            }
            let huff_records: Vec<&[u8]> = (huff_offset..huff_offset + huff_count)
                .map(|index| db.record(index))
                .collect();
            let mut decoder = HuffDecoder::load(&huff_records)?;
            for index in text_start..text_end {
                let record = db.record(index);
                let payload_len = record.len().saturating_sub(trailing_size(record, extra_flags));
                let unpacked = decoder.unpack(&record[..payload_len], 0)?;
                html_bytes.extend_from_slice(&unpacked);
            }
        }
        _ => {
            return Err(format!(
                "This book uses an unsupported compression method ({compression})."
            ));
        }
    }

    // Remove NUL padding and decode the text.
    while html_bytes.last() == Some(&0) {
        html_bytes.pop();
    }
    let mut html = decode_text(&html_bytes, text_encoding);
    if html.ends_with('#') {
        html.pop();
    }
    html = html.replace('\0', "");
    if html.trim().is_empty() {
        return Err("No readable text was found inside this book.".into());
    }

    let encoding_label = if text_encoding == 65001 {
        "UTF-8"
    } else if text_encoding == 1252 {
        "Windows-1252"
    } else {
        "UTF-8 (fallback)"
    };

    let full_name = if name_offset < rec0.len() {
        let end = name_offset.saturating_add(name_length).min(rec0.len());
        let bytes = &rec0[name_offset..end];
        let trimmed: Vec<u8> = bytes.iter().copied().take_while(|b| *b != 0).collect();
        decode_text(&trimmed, text_encoding).trim().to_string()
    } else {
        String::new()
    };

    let title = first_non_empty(&[
        exth.title_updated.clone().unwrap_or_default(),
        full_name,
        pdb_name.clone(),
    ])
    .unwrap_or_else(|| "Untitled book".to_string());
    let author = if exth.authors.is_empty() {
        String::new()
    } else {
        exth.authors.join(", ")
    };
    let description = exth
        .description
        .as_deref()
        .map(strip_html)
        .unwrap_or_default();
    let language = exth.language.clone().unwrap_or_default();

    // Images live after first_image_index; identify them by magic bytes rather
    // than trusting the whole tail of the file.
    let mut images: Vec<ImageOut> = Vec::new();
    let mut cover_index: Option<usize> = None;
    let mut image_bytes_total = 0usize;
    let mut skipped_large = false;

    if first_image != u32::MAX as usize && first_image < db.num_records() {
        let mut image_slot = 0usize;
        for rec_index in first_image..db.num_records() {
            let rec = db.record(rec_index);
            if let Some(mime) = detect_image_mime(rec) {
                image_slot += 1;
                if image_bytes_total.saturating_add(rec.len()) > MAX_IMAGE_BYTES {
                    skipped_large = true;
                    continue;
                }
                image_bytes_total += rec.len();
                images.push(ImageOut {
                    index: image_slot,
                    rec: rec_index,
                    mime,
                    bytes: rec.to_vec(),
                });
            }
        }
    }
    if skipped_large {
        warnings.push(
            "Some large images were left out so the conversion could finish within memory limits."
                .into(),
        );
    }

    if let Some(offset) = exth.cover_offset {
        let wanted_rec = first_image.saturating_add(offset as usize);
        if let Some(image) = images.iter().find(|image| image.rec == wanted_rec) {
            cover_index = Some(image.index);
        } else if exth.has_fake_cover {
            // Some books point at a placeholder; use the thumbnail if available.
            cover_index = images.first().map(|image| image.index);
        }
    }
    if cover_index.is_none() {
        // Fall back to the first image only when the HTML actually references it,
        // otherwise leave the cover to the PDF generator.
        if html.contains("recindex=\"00001\"") || html.contains("kindle:embed:00001") {
            cover_index = images.first().map(|image| image.index);
        }
    }

    let format_label = if format_version >= 8 {
        warnings.push(
            "This is a KF8/AZW3 book. Its text is extracted in compatibility mode; complex layouts may look simpler than in a Kindle.".into(),
        );
        "KF8".to_string()
    } else if format_version == 0 {
        "PalmDOC".to_string()
    } else {
        format!("MOBI {format_version}")
    };

    Ok(Book {
        title,
        author,
        publisher: exth.publisher.unwrap_or_default(),
        description,
        isbn: exth.isbn.unwrap_or_default(),
        language,
        rights: exth.rights.unwrap_or_default(),
        html,
        images,
        cover_index,
        format_label,
        compression_label: compression_label.to_string(),
        encoding_label: encoding_label.to_string(),
        text_records: text_end - text_start,
        warnings,
    })
}

fn parse_palmdoc(
    db: &PalmDb<'_>,
    _rec0: &[u8],
    compression: u16,
    text_count: usize,
    encryption: u16,
    pdb_name: String,
    mut warnings: Vec<String>,
) -> Result<Book, String> {
    if encryption != 0 {
        return Err("This PalmDOC/MOBI file is encrypted and can’t be unpacked.".into());
    }
    if compression != 1 && compression != 2 {
        return Err(format!(
            "This PalmDOC file uses an unsupported compression method ({compression})."
        ));
    }
    let end = 1usize.saturating_add(text_count).min(db.num_records());
    if end <= 1 {
        return Err("No readable text records were found in this file.".into());
    }
    let mut bytes = Vec::new();
    for index in 1..end {
        let record = db.record(index);
        if compression == 1 {
            bytes.extend_from_slice(record);
        } else {
            palmdoc_decompress_into(record, &mut bytes)?;
        }
    }
    let mut html = decode_text(&bytes, 1252).replace('\0', "");
    html = html.replace("\r ", "\n\n ");
    if html.trim().is_empty() {
        return Err("No readable text was found in this file.".into());
    }
    warnings.push("Old PalmDOC books are converted as plain formatted text.".into());
    Ok(Book {
        title: if pdb_name.is_empty() {
            "Untitled book".to_string()
        } else {
            pdb_name
        },
        author: String::new(),
        publisher: String::new(),
        description: String::new(),
        isbn: String::new(),
        language: String::new(),
        rights: String::new(),
        html,
        images: Vec::new(),
        cover_index: None,
        format_label: "PalmDOC".to_string(),
        compression_label: if compression == 1 { "None" } else { "PalmDOC" }.to_string(),
        encoding_label: "Windows-1252".to_string(),
        text_records: end - 1,
        warnings,
    })
}

// ---------------------------------------------------------------------------
// EXTH metadata
// ---------------------------------------------------------------------------

fn parse_exth(rec0: &[u8], start: usize, encoding: u32) -> Exth {
    let mut exth = Exth::default();
    if start + 12 > rec0.len() || &rec0[start..start + 4] != b"EXTH" {
        return exth;
    }
    let exth_len = read_u32(rec0, start + 4).unwrap_or(0) as usize;
    let count = read_u32(rec0, start + 8).unwrap_or(0) as usize;
    let limit = start.saturating_add(exth_len.max(12)).min(rec0.len());
    let mut position = start + 12;
    for _ in 0..count.min(1024) {
        if position + 8 > limit {
            break;
        }
        let record_type = read_u32(rec0, position).unwrap_or(0);
        let record_len = read_u32(rec0, position + 4).unwrap_or(0) as usize;
        if record_len < 8 || position + record_len > limit {
            break;
        }
        let payload = &rec0[position + 8..position + record_len];
        let text_value = || -> Option<String> {
            let cleaned: Vec<u8> = payload.iter().copied().take_while(|b| *b != 0).collect();
            let value = decode_text(&cleaned, encoding).trim().to_string();
            if value.is_empty() {
                None
            } else {
                Some(value)
            }
        };
        let int_value = |bytes: &[u8]| -> Option<u32> {
            if bytes.len() >= 4 {
                Some(u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]))
            } else {
                None
            }
        };
        match record_type {
            100 => {
                if let Some(value) = text_value() {
                    exth.authors.push(value);
                }
            }
            101 => exth.publisher = exth.publisher.or_else(text_value),
            103 => exth.description = exth.description.or_else(text_value),
            104 => exth.isbn = exth.isbn.or_else(text_value),
            105 => exth.subject = exth.subject.or_else(text_value),
            108 => {
                if let Some(value) = text_value() {
                    exth.contributors.push(value);
                }
            }
            109 => exth.rights = exth.rights.or_else(text_value),
            112 => exth.source = exth.source.or_else(text_value),
            503 => exth.title_updated = exth.title_updated.or_else(text_value),
            524 => exth.language = exth.language.or_else(text_value),
            121 => exth.kf8_boundary = int_value(payload),
            201 => exth.cover_offset = int_value(payload),
            203 => exth.has_fake_cover = int_value(payload).unwrap_or(0) != 0,
            _ => {}
        }
        position += record_len;
    }
    exth
}

// ---------------------------------------------------------------------------
// PalmDOC, trailing data, and HUFF/CDIC decompression
// ---------------------------------------------------------------------------

/// Length of trailing MOBI data entries (multibyte overlap, TBS, etc.) at the
/// end of a raw text record. Mirrors calibre's `sizeof_trailing_entries`.
fn trailing_size(data: &[u8], extra_flags: u32) -> usize {
    if extra_flags == 0 || data.is_empty() {
        return 0;
    }
    let size = data.len();
    let mut num = 0usize;
    let mut flags = extra_flags >> 1;
    let mut guard = 0;
    while flags != 0 && guard < 16 {
        if flags & 1 != 0 {
            let end = size.saturating_sub(num);
            if end == 0 {
                return 0;
            }
            let mut result: u32 = 0;
            let mut bitpos: u32 = 0;
            let mut p = end;
            while p > 0 {
                let v = data[p - 1];
                result |= ((v & 0x7F) as u32) << bitpos;
                bitpos += 7;
                p -= 1;
                if v & 0x80 != 0 || bitpos >= 28 {
                    break;
                }
            }
            let value = result as usize;
            if value > end {
                return 0;
            }
            num += value;
        }
        flags >>= 1;
        guard += 1;
    }
    if extra_flags & 1 != 0 && num < size {
        let off = size - num - 1;
        num += ((data[off] & 0x3) as usize) + 1;
    }
    num.min(size)
}

fn palmdoc_decompress_into(data: &[u8], out: &mut Vec<u8>) -> Result<(), String> {
    let mut i = 0usize;
    while i < data.len() {
        let c = data[i];
        i += 1;
        match c {
            0 => out.push(0),
            1..=8 => {
                let take = (c as usize).min(data.len().saturating_sub(i));
                out.extend_from_slice(&data[i..i + take]);
                i += take;
            }
            9..=0x7F => out.push(c),
            0x80..=0xBF => {
                if i >= data.len() {
                    break;
                }
                let pair = ((c as usize) << 8) | data[i] as usize;
                i += 1;
                let distance = (pair >> 3) & 0x7FF;
                let length = (pair & 0x07) + 3;
                if distance == 0 || distance > out.len() {
                    return Err("PalmDOC decompression failed: the book’s text records look damaged.".into());
                }
                for _ in 0..length {
                    let byte = out[out.len() - distance];
                    out.push(byte);
                }
            }
            _ => {
                out.push(b' ');
                out.push(c ^ 0x80);
            }
        }
    }
    Ok(())
}

struct HuffDecoder {
    dictionary: Vec<Option<(Vec<u8>, bool)>>,
    code_len: [u8; 256],
    code_term: [bool; 256],
    code_max: [u32; 256],
    min_codes: [u32; 33],
    max_codes: [u32; 33],
}

impl HuffDecoder {
    fn load(records: &[&[u8]]) -> Result<Self, String> {
        if records.is_empty() {
            return Err("HUFF/CDIC tables are empty.".into());
        }
        let huff = records[0];
        if huff.len() < 24 || &huff[0..4] != b"HUFF" {
            return Err("HUFF/CDIC table is missing its HUFF header.".into());
        }
        let header_len = read_u32(huff, 4).unwrap_or(0);
        if header_len != 0x18 {
            return Err("HUFF/CDIC table has an unexpected header length.".into());
        }
        let cache_offset = read_u32(huff, 8).unwrap_or(0) as usize;
        let base_offset = read_u32(huff, 12).unwrap_or(0) as usize;

        let mut decoder = HuffDecoder {
            dictionary: Vec::new(),
            code_len: [0; 256],
            code_term: [false; 256],
            code_max: [0; 256],
            min_codes: [0; 33],
            max_codes: [u32::MAX; 33],
        };

        for code in 0..256usize {
            let v = read_u32(huff, cache_offset + 4 * code)
                .ok_or("HUFF/CDIC code dictionary is truncated.")?;
            let code_length = (v & 0x1F) as u8;
            let term = (v & 0x80) != 0;
            let max_code = v >> 8;
            if code_length == 0 || code_length > 32 {
                return Err("HUFF/CDIC table contains an invalid code length.".into());
            }
            if code_length <= 8 && !term {
                return Err("HUFF/CDIC table contains a non-terminal short code.".into());
            }
            let adjusted = (((max_code as u64 + 1) << (32 - code_length)) - 1).min(u32::MAX as u64) as u32;
            decoder.code_len[code] = code_length;
            decoder.code_term[code] = term;
            decoder.code_max[code] = adjusted;
        }

        for length in 1..=32usize {
            let min = read_u32(huff, base_offset + 8 * (length - 1))
                .ok_or("HUFF/CDIC min/max code table is truncated.")?;
            let max = read_u32(huff, base_offset + 8 * (length - 1) + 4)
                .ok_or("HUFF/CDIC min/max code table is truncated.")?;
            let shift = 32 - length as u32;
            decoder.min_codes[length] = min.wrapping_shl(shift);
            let adjusted = (((max as u64 + 1) << shift) - 1).min(u32::MAX as u64) as u32;
            decoder.max_codes[length] = adjusted;
        }

        for cdic in &records[1..] {
            decoder.load_cdic(cdic)?;
        }
        Ok(decoder)
    }

    fn load_cdic(&mut self, cdic: &[u8]) -> Result<(), String> {
        if cdic.len() < 16 || &cdic[0..4] != b"CDIC" {
            return Err("HUFF/CDIC dictionary record is missing its CDIC header.".into());
        }
        let num_phrases = read_u32(cdic, 8).unwrap_or(0);
        let bits = read_u32(cdic, 12).unwrap_or(0);
        if bits > 16 {
            return Err("HUFF/CDIC dictionary has an invalid index width.".into());
        }
        let existing = self.dictionary.len() as u32;
        if num_phrases <= existing {
            return Ok(());
        }
        let wanted = ((1u32 << bits).min(num_phrases - existing)) as usize;
        for i in 0..wanted {
            let offset = read_u16(cdic, 16 + 2 * i).ok_or("HUFF/CDIC offset table is truncated.")? as usize;
            let position = 16usize
                .checked_add(offset)
                .ok_or("HUFF/CDIC dictionary offset overflow.")?;
            let header = read_u16(cdic, position).ok_or("HUFF/CDIC phrase header is out of bounds.")?;
            let length = (header & 0x7FFF) as usize;
            let compressed = (header & 0x8000) == 0;
            let start = position + 2;
            let end = start
                .checked_add(length)
                .ok_or("HUFF/CDIC phrase length overflow.")?;
            if end > cdic.len() {
                return Err("HUFF/CDIC dictionary phrase points past its record.".into());
            }
            self.dictionary.push(Some((cdic[start..end].to_vec(), !compressed)));
        }
        Ok(())
    }

    fn unpack(&mut self, data: &[u8], depth: u8) -> Result<Vec<u8>, String> {
        if depth > 12 {
            return Err("HUFF/CDIC dictionary recursion is too deep.".into());
        }
        let total_bits = data.len().saturating_mul(8);
        let mut bitpos = 0usize;
        let mut out = Vec::new();
        while bitpos < total_bits {
            let code = read_bits32(data, bitpos);
            let first = (code >> 24) as usize;
            let mut code_length = self.code_len[first] as usize;
            if code_length == 0 || code_length > 32 {
                return Err("HUFF/CDIC stream contains an invalid code.".into());
            }
            let mut max_code = self.code_max[first];
            if !self.code_term[first] {
                let mut found = None;
                for length in code_length..=32 {
                    if code >= self.min_codes[length] {
                        found = Some(length);
                        break;
                    }
                }
                let length = found.ok_or("HUFF/CDIC stream contains a code outside the table.")?;
                code_length = length;
                max_code = self.max_codes[code_length];
            }
            // The final partial code at the end of a record is zero padding,
            // not a real symbol. Match calibre: allow the symbol that lands
            // exactly on the last bit, but stop before reading past it.
            if bitpos + code_length > total_bits {
                break;
            }
            if max_code < code {
                return Err("HUFF/CDIC stream indexes outside its dictionary.".into());
            }
            let index = ((max_code - code) >> (32 - code_length)) as usize;
            let entry = self
                .dictionary
                .get(index)
                .ok_or("HUFF/CDIC stream references a missing dictionary entry.")?
                .clone()
                .ok_or("HUFF/CDIC dictionary cycle detected.")?;
            let bytes = if entry.1 {
                entry.0
            } else {
                // Mark the slot as in-progress (None) while expanding it so a
                // malformed dictionary can't recurse forever.
                if let Some(slot) = self.dictionary.get_mut(index) {
                    *slot = None;
                }
                let expanded = self.unpack(&entry.0, depth + 1)?;
                if let Some(slot) = self.dictionary.get_mut(index) {
                    *slot = Some((expanded.clone(), true));
                }
                expanded
            };
            out.extend_from_slice(&bytes);
            bitpos += code_length;
        }
        Ok(out)
    }
}

fn read_bits32(data: &[u8], start_bit: usize) -> u32 {
    let mut value = 0u32;
    for i in 0..32 {
        let pos = start_bit + i;
        let byte = data.get(pos / 8).copied().unwrap_or(0);
        let bit = (byte >> (7 - (pos % 8))) & 1;
        value = (value << 1) | bit as u32;
    }
    value
}

// ---------------------------------------------------------------------------
// Text / image helpers
// ---------------------------------------------------------------------------

fn detect_image_mime(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF {
        Some("image/jpeg")
    } else if bytes.len() >= 8 && &bytes[0..8] == b"\x89PNG\r\n\x1a\n" {
        Some("image/png")
    } else if bytes.len() >= 6 && (&bytes[0..6] == b"GIF87a" || &bytes[0..6] == b"GIF89a") {
        Some("image/gif")
    } else if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        Some("image/webp")
    } else if bytes.len() >= 2 && &bytes[0..2] == b"BM" {
        Some("image/bmp")
    } else {
        None
    }
}

fn cp1252_char(byte: u8) -> char {
    match byte {
        0x80 => '\u{20AC}',
        0x82 => '\u{201A}',
        0x83 => '\u{0192}',
        0x84 => '\u{201E}',
        0x85 => '\u{2026}',
        0x86 => '\u{2020}',
        0x87 => '\u{2021}',
        0x88 => '\u{02C6}',
        0x89 => '\u{2030}',
        0x8A => '\u{0160}',
        0x8B => '\u{2039}',
        0x8C => '\u{0152}',
        0x8E => '\u{017D}',
        0x91 => '\u{2018}',
        0x92 => '\u{2019}',
        0x93 => '\u{201C}',
        0x94 => '\u{201D}',
        0x95 => '\u{2022}',
        0x96 => '\u{2013}',
        0x97 => '\u{2014}',
        0x98 => '\u{02DC}',
        0x99 => '\u{2122}',
        0x9A => '\u{0161}',
        0x9B => '\u{203A}',
        0x9C => '\u{0153}',
        0x9E => '\u{017E}',
        0x9F => '\u{0178}',
        _ => byte as char,
    }
}

fn decode_text(bytes: &[u8], encoding: u32) -> String {
    if encoding == 1252 {
        bytes.iter().map(|byte| cp1252_char(*byte)).collect()
    } else {
        String::from_utf8_lossy(bytes).into_owned()
    }
}

fn decode_pdb_name(bytes: &[u8]) -> String {
    let end = bytes.iter().position(|b| *b == 0).unwrap_or(bytes.len());
    String::from_utf8_lossy(&bytes[..end]).trim().to_string()
}

fn strip_html(input: &str) -> String {
    let mut without_tags = String::with_capacity(input.len());
    let mut in_tag = false;
    for ch in input.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => {
                in_tag = false;
                without_tags.push(' ');
            }
            _ if !in_tag => without_tags.push(ch),
            _ => {}
        }
    }
    let replaced = without_tags
        .replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'");
    replaced.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn first_non_empty(candidates: &[String]) -> Option<String> {
    candidates
        .iter()
        .map(|value| value.trim())
        .find(|value| !value.is_empty())
        .map(|value| value.to_string())
}

fn read_u16(data: &[u8], offset: usize) -> Option<u16> {
    let slice = data.get(offset..offset.checked_add(2)?)?;
    Some(u16::from_be_bytes([slice[0], slice[1]]))
}

fn read_u32(data: &[u8], offset: usize) -> Option<u32> {
    let slice = data.get(offset..offset.checked_add(4)?)?;
    Some(u32::from_be_bytes([slice[0], slice[1], slice[2], slice[3]]))
}

// ---------------------------------------------------------------------------
// JSON + Base64 without dependencies
// ---------------------------------------------------------------------------

fn push_json_str(out: &mut String, value: &str) {
    out.push('"');
    for ch in value.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            '\u{08}' => out.push_str("\\b"),
            '\u{0C}' => out.push_str("\\f"),
            ch if (ch as u32) < 0x20 => {
                let _ = write!(out, "\\u{:04x}", ch as u32);
            }
            ch => out.push(ch),
        }
    }
    out.push('"');
}

fn b64_encode_into(bytes: &[u8], out: &mut String) {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut chunks = bytes.chunks_exact(3);
    for chunk in &mut chunks {
        let n = ((chunk[0] as u32) << 16) | ((chunk[1] as u32) << 8) | chunk[2] as u32;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(TABLE[((n >> 6) & 63) as usize] as char);
        out.push(TABLE[(n & 63) as usize] as char);
    }
    let remainder = chunks.remainder();
    match remainder.len() {
        0 => {}
        1 => {
            let n = (remainder[0] as u32) << 16;
            out.push(TABLE[((n >> 18) & 63) as usize] as char);
            out.push(TABLE[((n >> 12) & 63) as usize] as char);
            out.push('=');
            out.push('=');
        }
        2 => {
            let n = ((remainder[0] as u32) << 16) | ((remainder[1] as u32) << 8);
            out.push(TABLE[((n >> 18) & 63) as usize] as char);
            out.push(TABLE[((n >> 12) & 63) as usize] as char);
            out.push(TABLE[((n >> 6) & 63) as usize] as char);
            out.push('=');
        }
        _ => {}
    }
}

// ---------------------------------------------------------------------------
// Native unit tests
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    fn fixture(name: &str) -> Vec<u8> {
        let path = format!("{}/../../tests/fixtures/{}", env!("CARGO_MANIFEST_DIR"), name);
        std::fs::read(&path).expect("fixture should exist")
    }

    #[test]
    fn parses_alice_with_text_and_cover() {
        let data = fixture("alice.mobi");
        let book = parse_book(&data).expect("alice should parse");
        assert_eq!(book.title, "Alice's Adventures in Wonderland");
        assert_eq!(book.author, "Lewis Carroll");
        assert_eq!(book.format_label, "MOBI 6");
        assert_eq!(book.images.len(), 2);
        assert!(book.html.contains("Curiouser and curiouser"));
        assert!(book.cover_index.is_some());
        let json = book.to_json();
        assert!(json.starts_with("{\"ok\":true"));
        assert!(json.contains("\"coverIndex\":1"));
    }

    #[test]
    fn parses_illustrated_alice_with_inline_images() {
        let data = fixture("alice-illustrated.mobi");
        let book = parse_book(&data).expect("illustrated alice should parse");
        assert_eq!(book.format_label, "MOBI 6");
        assert!(book.images.len() > 40, "expected lots of illustrations");
        assert!(book.html.contains("recindex=\"00038\""));
        assert!(book.images.iter().any(|image| image.mime == "image/jpeg"));
        let json = book.to_json();
        assert!(json.contains("\"images\""));
    }

    #[test]
    fn rejects_random_bytes() {
        let error = parse_book(b"this is definitely not a book").unwrap_err();
        assert!(error.contains("MOBI"));
    }

    #[test]
    fn trailing_size_matches_calibre() {
        // data = payload + overlap(1 byte) + entry(5 bytes: 4 data bytes + size byte 0x85)
        let mut record = vec![b'a'; 4090];
        record.push(0x00); // 1 overlap byte: size = (0 & 3) + 1 = 1
        record.extend_from_slice(&[1, 2, 3, 4]); // entry data
        record.push(0x85); // 5 = 4 data + 1 size byte, terminates varint
        assert_eq!(trailing_size(&record, 3), 6);
    }

    #[test]
    fn base64_encoding_works() {
        let mut out = String::new();
        b64_encode_into(b"hello world\n", &mut out);
        assert_eq!(out, "aGVsbG8gd29ybGQK");
        out.clear();
        b64_encode_into(b"a", &mut out);
        assert_eq!(out, "YQ==");
        out.clear();
        b64_encode_into(b"ab", &mut out);
        assert_eq!(out, "YWI=");
    }

    #[test]
    fn json_escaping_is_safe() {
        let mut out = String::new();
        push_json_str(&mut out, "a\"b\\c\n\u{0001}");
        assert_eq!(out, "\"a\\\"b\\\\c\\n\\u0001\"");
    }
}
