/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly VITE_ROSBRIDGE_URL?: string;
  readonly VITE_GAZEBO_STREAM_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
