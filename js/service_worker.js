import { Autoload, tabReplaced } from './functions.js';

chrome.runtime.onStartup.addListener(async () => {
  await Autoload.reset();
  if (!chrome.windows.onCreated.hasListener(Autoload.windowCreated)) {
    chrome.windows.onCreated.addListener(Autoload.windowCreated);
  }
  await Autoload.manual();
});

chrome.tabs.onReplaced?.addListener(tabReplaced);

// Open the welcome page once on first install.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
});
