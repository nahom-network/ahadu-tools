import { useRef, useState } from 'react';
import { AlertCircle, Download, FormInput, Upload } from 'lucide-react';
import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
} from 'pdf-lib';
import { downloadBlob, sanitizeFilename } from '../lib/format';
import { useToast } from '../context/ToastContext';

type FieldKind = 'text' | 'checkbox' | 'dropdown' | 'radio' | 'other';

interface FieldInfo {
  name: string;
  kind: FieldKind;
  options?: string[];
  value?: string;
  checked?: boolean;
}

export default function PdfFormFillerTool() {
  const { notify } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const sourceRef = useRef<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('');
  const [fields, setFields] = useState<FieldInfo[]>([]);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [flatten, setFlatten] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [output, setOutput] = useState<{ bytes: Uint8Array; name: string } | null>(null);

  async function loadFile(selected: File) {
    setBusy(true);
    setError('');
    setOutput(null);
    try {
      const bytes = new Uint8Array(await selected.arrayBuffer());
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
      const form = doc.getForm();
      const infos: FieldInfo[] = [];
      const initial: Record<string, string | boolean> = {};
      for (const field of form.getFields()) {
        const name = field.getName();
        if (field instanceof PDFTextField) {
          infos.push({ name, kind: 'text', value: field.getText() ?? '' });
          initial[name] = field.getText() ?? '';
        } else if (field instanceof PDFCheckBox) {
          infos.push({ name, kind: 'checkbox', checked: field.isChecked() });
          initial[name] = field.isChecked();
        } else if (field instanceof PDFDropdown) {
          const options = field.getOptions();
          const selectedValue = field.getSelected()[0] ?? '';
          infos.push({ name, kind: 'dropdown', options, value: selectedValue });
          initial[name] = selectedValue;
        } else if (field instanceof PDFRadioGroup) {
          const options = field.getOptions();
          const selectedValue = field.getSelected() ?? '';
          infos.push({ name, kind: 'radio', options, value: selectedValue });
          initial[name] = selectedValue;
        } else if (field instanceof PDFOptionList) {
          const options = field.getOptions();
          const selectedValue = field.getSelected()[0] ?? '';
          infos.push({ name, kind: 'dropdown', options, value: selectedValue });
          initial[name] = selectedValue;
        } else {
          infos.push({ name, kind: 'other' });
        }
      }
      sourceRef.current = bytes;
      setFileName(selected.name);
      setFields(infos);
      setValues(initial);
      if (infos.length === 0) {
        setError('This PDF has no fillable AcroForm fields. It may be a flat scanned form.');
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not open that PDF.');
    } finally {
      setBusy(false);
    }
  }

  async function fill() {
    if (!sourceRef.current) return;
    setBusy(true);
    setError('');
    try {
      const doc = await PDFDocument.load(sourceRef.current, { ignoreEncryption: true, updateMetadata: false });
      const form = doc.getForm();
      for (const field of form.getFields()) {
        const name = field.getName();
        const value = values[name];
        if (field instanceof PDFTextField) {
          field.setText(typeof value === 'string' ? value : '');
        } else if (field instanceof PDFCheckBox) {
          if (value) field.check();
          else field.uncheck();
        } else if (field instanceof PDFDropdown) {
          if (typeof value === 'string' && value) field.select(value);
          else field.clear();
        } else if (field instanceof PDFRadioGroup) {
          if (typeof value === 'string' && value) field.select(value);
        } else if (field instanceof PDFOptionList) {
          if (typeof value === 'string' && value) field.select(value);
          else field.clear();
        }
      }
      if (flatten) {
        try {
          form.flatten();
        } catch {
          // Some exotic fields can’t be flattened; save interactive values instead.
        }
      }
      const bytes = await doc.save();
      setOutput({ bytes, name: `${sanitizeFilename(fileName, 'form')}-filled.pdf` });
      notify('Filled PDF ready');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not fill those fields.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="tool-pad">
      <div className="qr-drop pdf-file-drop">
        <input
          ref={inputRef}
          id="pdf-form-file"
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          onChange={(event) => {
            const selected = event.target.files?.[0];
            if (selected) void loadFile(selected);
          }}
        />
        <span className="qr-reader-icon">
          <FormInput size={32} aria-hidden="true" />
        </span>
        <strong>{fileName || 'PDF form filler'}</strong>
        <span className="field-hint">Open a fillable PDF, type your answers, and download the completed form.</span>
        <button type="button" className="btn btn--primary" disabled={busy} onClick={() => inputRef.current?.click()}>
          <Upload size={15} aria-hidden="true" /> {fileName ? 'Open another PDF' : 'Choose a fillable PDF'}
        </button>
      </div>

      {error && (
        <div className="alert" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {fields.length > 0 && (
        <>
          <div className="util-pane">
            <div className="util-head">
              <span className="field-label">{fields.length} field{fields.length === 1 ? '' : 's'} found</span>
              <label className="check">
                <input type="checkbox" checked={flatten} onChange={(event) => setFlatten(event.target.checked)} />
                Flatten fields into the page
              </label>
            </div>
            <div className="form-field-grid">
              {fields.map((field) => (
                <div className="field" key={field.name}>
                  {field.kind === 'checkbox' ? (
                    <label className="check">
                      <input
                        type="checkbox"
                        checked={Boolean(values[field.name])}
                        onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.checked }))}
                      />
                      {field.name}
                    </label>
                  ) : field.kind === 'dropdown' || field.kind === 'radio' ? (
                    <>
                      <label className="field-label" htmlFor={`form-${field.name}`}>{field.name}</label>
                      <select
                        id={`form-${field.name}`}
                        className="select"
                        value={typeof values[field.name] === 'string' ? (values[field.name] as string) : ''}
                        onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                      >
                        <option value="">— choose —</option>
                        {(field.options ?? []).map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </>
                  ) : field.kind === 'text' ? (
                    <>
                      <label className="field-label" htmlFor={`form-${field.name}`}>{field.name}</label>
                      <input
                        id={`form-${field.name}`}
                        className="input"
                        value={typeof values[field.name] === 'string' ? (values[field.name] as string) : ''}
                        onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))}
                      />
                    </>
                  ) : (
                    <span className="field-hint">{field.name} (unsupported field type)</span>
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="inline-actions">
            <button type="button" className="btn btn--primary" disabled={busy} onClick={fill}>
              {busy ? 'Filling…' : 'Fill & prepare PDF'}
            </button>
          </div>
        </>
      )}

      {output && (
        <div className="util-card util-card--accent">
          <div className="util-card-head">
            <strong>Filled PDF ready</strong>
            <span className="tag tag--lime">{flatten ? 'Flattened' : 'Interactive fields'}</span>
          </div>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              downloadBlob(new Blob([output.bytes.slice().buffer], { type: 'application/pdf' }), output.name);
              notify('Filled PDF downloaded');
            }}
          >
            <Download size={15} aria-hidden="true" /> Download filled PDF
          </button>
        </div>
      )}
      <p className="tool-privacy-line">Form fields are read and written with pdf-lib on-device; no form data is uploaded.</p>
    </div>
  );
}
