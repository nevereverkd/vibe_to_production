import { defineConfig } from 'vite';
import { artifactEndpoint } from './server/artifact';
import { avatarEndpoint } from './server/avatar';
import { jobsEndpoint } from './server/jobs';
export default defineConfig({
  plugins:[artifactEndpoint(),avatarEndpoint(),jobsEndpoint()],
  server:{host:'127.0.0.1',port:5173,strictPort:true},
  preview:{host:'127.0.0.1',port:4173,strictPort:true},
});
