import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { initPwa } from './lib/pwa.svelte';
import { initPush } from './lib/online';

initPwa();
initPush();
mount(App, { target: document.getElementById('app')! });
