import { defineConfig } from 'vite';
import { artifactEndpoint } from './server/artifact';
import { avatarEndpoint } from './server/avatar';
export default defineConfig({
  plugins:[artifactEndpoint(),avatarEndpoint()],
  server:{host:'127.0.0.1',port:5173,strictPort:true},
  preview:{host:'127.0.0.1',port:4173,strictPort:true},
});
