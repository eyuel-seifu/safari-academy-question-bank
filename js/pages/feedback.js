import { boot } from '../ui/layout.js';
import { redirectIfStudent } from '../core/auth.js';
redirectIfStudent();
await boot({ nav: 'feedback', bank: false });
