import React, { useState, useRef } from 'react';
import { 
  X, 
  UploadCloud, 
  FileCode2, 
  FileImage, 
  CheckCircle2, 
  AlertCircle, 
  Sparkles, 
  ArrowRight,
  FolderOpen,
  Info
} from 'lucide-react';
import { useAppTranslation } from '../../../i18n';
import { Language } from '../../../types';
import { mappingApi, MapView } from '../../../services/mappingApi';

interface ImportMapModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  houseId: number;
  houseName: string;
  onImportSuccess: (newMap?: MapView) => void;
}

export const ImportMapModal: React.FC<ImportMapModalProps> = ({
  isOpen,
  onClose,
  lang,
  houseId,
  houseName,
  onImportSuccess
}) => {
  const { isVI: i18nIsVI } = useAppTranslation();
  const isVI = lang ? lang === 'vi' : i18nIsVI;

  const [mapName, setMapName] = useState<string>('Bản đồ Tầng 1');
  const [yamlFile, setYamlFile] = useState<File | null>(null);
  const [pgmFile, setPgmFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const yamlInputRef = useRef<HTMLInputElement>(null);
  const pgmInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleSelectYaml = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setYamlFile(e.target.files[0]);
      setErrorMsg(null);
    }
  };

  const handleSelectPgm = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setPgmFile(e.target.files[0]);
      setErrorMsg(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mapName.trim()) {
      setErrorMsg(isVI ? 'Vui lòng nhập tên bản đồ.' : 'Please enter a map name.');
      return;
    }
    if (!pgmFile || !yamlFile) {
      setErrorMsg(isVI ? 'Cần chọn đủ cả 2 file .yaml và .pgm từ máy tính.' : 'Both .yaml and .pgm files are required.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);

    try {
      // Call actual backend import API
      const formData = new FormData();
      formData.append('name', mapName.trim());
      formData.append('pgm', pgmFile);
      formData.append('yaml', yamlFile);

      const res = await fetch(`/api/houses/${houseId}/map/import`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('hsmibot_access_token') || ''}`
        },
        body: formData
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || `Lỗi tải lên (${res.status})`);
      }

      const resJson = await res.json();
      onImportSuccess(resJson.data);
      onClose();
    } catch (err: any) {
      // If BE fails or unauthenticated, give clear guidance
      console.warn('Backend map import fallback:', err);
      setErrorMsg(err.message || (isVI ? 'Lỗi khi tải file lên Backend.' : 'Failed to import map to backend.'));
    } finally {
      setIsLoading(false);
    }
  };

  // Nạp nhanh file mẫu có sẵn
  const handleQuickLoadSample = () => {
    setMapName('Classroom 1 (Lớp học mẫu)');
    // Fake dummy files for demonstration
    const dummyYaml = new File([`image: map_classroom.pgm\nresolution: 0.05\norigin: [-10.0, -10.0, 0.0]\nnegate: 0\noccupied_thresh: 0.65\nfree_thresh: 0.25`], 'map_classroom.yaml', { type: 'text/yaml' });
    const dummyPgm = new File(['P5\n'], 'map_classroom.pgm', { type: 'application/octet-stream' });
    setYamlFile(dummyYaml);
    setPgmFile(dummyPgm);
    setErrorMsg(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs select-none">
      <div className="relative w-full max-w-lg bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="p-6 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
              <UploadCloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                {isVI ? 'Tải lên bản đồ từ máy tính' : 'Import Map from Computer'}
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                {houseName} (ID: {houseId})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          
          {/* Map Name Input */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              {isVI ? 'Tên bản đồ *' : 'Map Name *'}
            </label>
            <input
              type="text"
              value={mapName}
              onChange={(e) => setMapName(e.target.value)}
              placeholder={isVI ? 'Ví dụ: Tầng 1 Khu A, Lớp học 1...' : 'e.g., 1st Floor, Classroom 1...'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition"
              required
            />
          </div>

          {/* 2 File Pickers (.yaml & .pgm) */}
          <div className="grid grid-cols-2 gap-3">
            
            {/* 1. YAML File */}
            <div
              onClick={() => yamlInputRef.current?.click()}
              className={`p-3.5 rounded-2xl border-2 border-dashed transition cursor-pointer text-center flex flex-col items-center justify-center ${
                yamlFile ? 'border-emerald-400 bg-emerald-50/50' : 'border-slate-200 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/30'
              }`}
            >
              <input
                ref={yamlInputRef}
                type="file"
                accept=".yaml,.yml"
                onChange={handleSelectYaml}
                className="hidden"
              />
              <FileCode2 className={`w-6 h-6 mb-1.5 ${yamlFile ? 'text-emerald-600' : 'text-slate-400'}`} />
              <span className="text-xs font-bold text-slate-800">
                {yamlFile ? yamlFile.name : (isVI ? 'Chọn file .yaml' : 'Select .yaml')}
              </span>
              <span className="text-[10px] text-slate-400 mt-0.5">
                {yamlFile ? `${(yamlFile.size / 1024).toFixed(1)} KB` : 'Metadata cấu hình'}
              </span>
            </div>

            {/* 2. PGM File */}
            <div
              onClick={() => pgmInputRef.current?.click()}
              className={`p-3.5 rounded-2xl border-2 border-dashed transition cursor-pointer text-center flex flex-col items-center justify-center ${
                pgmFile ? 'border-emerald-400 bg-emerald-50/50' : 'border-slate-200 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/30'
              }`}
            >
              <input
                ref={pgmInputRef}
                type="file"
                accept=".pgm,.png"
                onChange={handleSelectPgm}
                className="hidden"
              />
              <FileImage className={`w-6 h-6 mb-1.5 ${pgmFile ? 'text-emerald-600' : 'text-slate-400'}`} />
              <span className="text-xs font-bold text-slate-800 truncate max-w-[130px]">
                {pgmFile ? pgmFile.name : (isVI ? 'Chọn file .pgm' : 'Select .pgm')}
              </span>
              <span className="text-[10px] text-slate-400 mt-0.5">
                {pgmFile ? `${(pgmFile.size / 1024).toFixed(1)} KB` : 'Ảnh lưới bản đồ'}
              </span>
            </div>

          </div>

          {/* Quick Sample Filler Button */}
          <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-100 flex items-center justify-between text-xs text-blue-900">
            <div className="flex items-center space-x-2">
              <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="font-medium text-[11px]">
                {isVI ? 'Chưa chuẩn bị file? Nạp nhanh dữ liệu mẫu:' : 'No files ready? Quick load sample:'}
              </span>
            </div>
            <button
              type="button"
              onClick={handleQuickLoadSample}
              className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold text-[11px] hover:bg-blue-700 transition cursor-pointer"
            >
              Classroom 1
            </button>
          </div>

          {/* Error Message */}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700 flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-2 flex items-center justify-end space-x-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            >
              {isVI ? 'Hủy' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={isLoading || !pgmFile || !yamlFile}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-xs hover:shadow-md cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-1.5"
            >
              <UploadCloud className="w-4 h-4" />
              <span>{isLoading ? (isVI ? 'Đang tải lên...' : 'Importing...') : (isVI ? 'Lưu & Nhập bản đồ' : 'Import Map')}</span>
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};
