import React, { useState, useRef, useEffect } from 'react';
import { Upload, FileText, CheckCircle2, X, Eye, AlertCircle } from 'lucide-react';

export interface DropzoneUploadPayload {
  file: File | null;
  fileName: string | null;
  dataUrl?: string;
  fileSize?: number;
  fileType?: string;
}

interface DropzoneProps {
  label: string;
  accept?: string;
  maxSizeMB?: number;
  initialFileName?: string;
  initialDataUrl?: string;
  initialFileSize?: number;
  helperText?: string;
  disabled?: boolean;
  onFileSelect?: (file: File | null) => void;
  onFileUpload?: (payload: DropzoneUploadPayload) => void;
  onPreview?: (payload: {
    fileName: string;
    dataUrl?: string;
    fileType?: string;
    fileSize?: number;
  }) => void;
  required?: boolean;
}

const formatFileSize = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const Dropzone: React.FC<DropzoneProps> = ({
  label,
  accept = '.pdf,.png,.jpg,.jpeg',
  maxSizeMB = 5,
  initialFileName,
  initialDataUrl,
  initialFileSize,
  helperText,
  disabled = false,
  onFileSelect,
  onFileUpload,
  onPreview,
  required = false
}) => {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string | null>(initialFileName || null);
  const [dataUrl, setDataUrl] = useState<string | undefined>(initialDataUrl);
  const [fileSize, setFileSize] = useState<number | undefined>(initialFileSize);
  const [fileType, setFileType] = useState<string | undefined>(undefined);
  const [progress, setProgress] = useState<number>(initialFileName ? 100 : 0);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [errorText, setErrorText] = useState<string>('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFileName(initialFileName || null);
    setDataUrl(initialDataUrl);
    setFileSize(initialFileSize);
    setProgress(initialFileName ? 100 : 0);
    setIsUploading(false);
    setErrorText('');
    if (!initialFileName) {
      setSelectedFile(null);
    }
  }, [initialFileName, initialDataUrl, initialFileSize]);

  const simulateUpload = () => {
    setIsUploading(true);
    setProgress(15);
    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          clearInterval(interval);
          setIsUploading(false);
          return 100;
        }
        return prev + 25;
      });
    }, 120);
  };

  const handleFiles = (files: FileList | null) => {
    if (disabled || !files || files.length === 0) return;
    const file = files[0];
    setErrorText('');

    if (file.size > maxSizeMB * 1024 * 1024) {
      setErrorText(`Ukuran file "${file.name}" melebihi batas maksimum ${maxSizeMB} MB.`);
      return;
    }

    setSelectedFile(file);
    setFileName(file.name);
    setFileSize(file.size);
    setFileType(file.type);
    simulateUpload();

    if (onFileSelect) onFileSelect(file);

    const emitPayload = (resolvedDataUrl?: string) => {
      setDataUrl(resolvedDataUrl);
      if (onFileUpload) {
        onFileUpload({
          file,
          fileName: file.name,
          dataUrl: resolvedDataUrl,
          fileSize: file.size,
          fileType: file.type
        });
      }
    };

    // Persist small files (< 1.5 MB) as data URL for localStorage & inline preview
    if (file.size <= 1.5 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        emitPayload(typeof reader.result === 'string' ? reader.result : undefined);
      };
      reader.onerror = () => {
        emitPayload(URL.createObjectURL(file));
      };
      reader.readAsDataURL(file);
    } else {
      emitPayload(URL.createObjectURL(file));
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (disabled) return;
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const removeFile = () => {
    if (disabled) return;
    setSelectedFile(null);
    setFileName(null);
    setDataUrl(undefined);
    setFileSize(undefined);
    setFileType(undefined);
    setProgress(0);
    setIsUploading(false);
    setErrorText('');
    if (inputRef.current) inputRef.current.value = '';
    if (onFileSelect) onFileSelect(null);
    if (onFileUpload) {
      onFileUpload({ file: null, fileName: null });
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-xs font-semibold text-gray-700">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
        {helperText && <span className="text-[10px] text-gray-500">{helperText}</span>}
      </div>

      {!fileName ? (
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          onClick={() => !disabled && inputRef.current?.click()}
          className={`relative border-2 border-dashed rounded-xl p-4 text-center transition-all ${
            disabled
              ? 'border-gray-200 bg-gray-100/70 cursor-not-allowed opacity-70'
              : dragActive
                ? 'border-blue-500 bg-blue-50/80 scale-[1.01] cursor-pointer'
                : 'border-gray-300 hover:border-blue-400 bg-gray-50/50 hover:bg-gray-50 cursor-pointer'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            disabled={disabled}
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <div className="flex flex-col items-center justify-center gap-1.5">
            <div className="w-10 h-10 rounded-full bg-blue-100/80 text-blue-600 flex items-center justify-center">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-gray-800">
                Tarik &amp; Lepas file ke sini, atau{' '}
                <span className="text-blue-600 underline">Pilih File</span>
              </p>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Format: {accept.replace(/\./g, '').toUpperCase().split(',').join(', ')} (Maks.{' '}
                {maxSizeMB} MB)
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="border border-gray-200 rounded-xl p-3 bg-white shadow-sm space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-gray-800 truncate">{fileName}</p>
                <p className="text-[10px] text-emerald-600 font-medium flex items-center gap-1.5 tabular-nums">
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  <span>Berhasil Diunggah</span>
                  {fileSize ? <span className="text-gray-400">· {formatFileSize(fileSize)}</span> : null}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {onPreview && (
                <button
                  type="button"
                  onClick={() =>
                    onPreview({
                      fileName,
                      dataUrl,
                      fileType: fileType || selectedFile?.type,
                      fileSize
                    })
                  }
                  className="p-1.5 text-gray-500 hover:text-blue-600 rounded-lg hover:bg-blue-50 transition-colors"
                  title="Pratinjau Dokumen"
                >
                  <Eye className="w-4 h-4" />
                </button>
              )}
              {!disabled && (
                <>
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="px-2 py-1 text-[10px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
                    title="Ganti File"
                  >
                    Ganti
                  </button>
                  <button
                    type="button"
                    onClick={removeFile}
                    className="p-1.5 text-gray-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                    title="Hapus File"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <input
                    ref={inputRef}
                    type="file"
                    accept={accept}
                    className="hidden"
                    onChange={(e) => handleFiles(e.target.files)}
                  />
                </>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          {isUploading && (
            <div className="space-y-1 pt-1">
              <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-blue-600 h-full rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-[10px] text-gray-500 text-right tabular-nums">
                Mengunggah... {progress}%
              </p>
            </div>
          )}
        </div>
      )}

      {errorText && (
        <p className="text-[11px] text-rose-600 font-medium flex items-center gap-1 pt-0.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorText}</span>
        </p>
      )}
    </div>
  );
};
