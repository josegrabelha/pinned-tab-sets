# Pinned Tab Sets

Save your pinned tabs as named sets and reload them in one click.

A browser extension for Chrome, Edge, and Firefox.

## Install

- [Chrome Web Store](https://chromewebstore.google.com/detail/pinned-tab-sets/elpemeiocfbbkbbmplkfccfmdmdondmg)
- [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/pinned-tab-sets/)

## Features

- Save the current pinned tabs as a named set.
- Open a set in one click, replacing the current pinned tabs or keeping them.
- Undo, when tabs that were not saved in any set are replaced.
- Edit the name, color, and links of a set.
- Autoload one or more sets when the browser starts.
- Reorder, search, and delete sets.
- Import and export sets as JSON.
- Sync sets and preferences between your computers with the sync of your browser.
- System, light, and dark themes.
- Available in 11 languages.

## Usage

1. Pin the tabs you want in a set.
2. Click the extension button, then **Save pinned tabs**, and give the set a name.
3. Open a set with the arrow button, which replaces the pinned tabs in the current window, or with the plus button, which keeps them.
4. Click the save button of the open set to update it with the current pinned tabs. An orange dot shows that you pinned or closed tabs.
5. Click the pencil to change the name, color, or links of a set.
6. Turn on **Autoload** for the sets you want to open when the browser starts. They open together, and the first one of the list becomes the active set.
7. Use the menu to change the language, or to export and import your sets.

The browser limits each set to about 8 KB, which is enough for dozens of typical links. The extension tells you when a set is too big to save.

To open the popup from the keyboard in Chrome or Edge, set a shortcut for the extension in `chrome://extensions/shortcuts` or `edge://extensions/shortcuts`.

## Install from Source

- **Chrome/Edge:** open `chrome://extensions` or `edge://extensions`, enable **Developer mode**, click **Load unpacked**, and select this folder.
- **Firefox:** copy `manifest-firefox.json` over `manifest.json`, open `about:debugging`, choose **This Firefox**, click **Load Temporary Add-on**, and select `manifest.json`.

## Privacy

No accounts, analytics, or external servers. See the [Privacy Policy](PRIVACY.md).

## Support and Contributing

Found a bug or have a suggestion? [Open an issue](https://github.com/josegrabelha/pinned-tab-sets/issues). To contribute code, see [CONTRIBUTING.md](CONTRIBUTING.md). Release notes are in [CHANGELOG.md](CHANGELOG.md).

## Credits

Based on **save-pinned-tabs** by **Jussi Mäkilä**, licensed under the MIT License. Improvements and new code © 2025 **Jose Abelha**.

Icons by [Tabler Icons](https://tabler.io/icons), licensed under the MIT License.

## License

Released under the [MIT License](LICENSE).
