import { start } from '../core/app.ts';
import { babylon } from './adapter.ts';

start('babylon', babylon).catch((error) => {
  document.body.textContent = String(error);
  console.error(error);
});
