# Contributing to Pinned Tab Sets

Thank you for your interest in improving Pinned Tab Sets. Bug reports,
suggestions, and pull requests are welcome.

## Local Development

There is no build step. Clone the repository and load it in your browser:

- **Chrome/Edge:** open `chrome://extensions` or `edge://extensions`, enable
  **Developer mode**, click **Load unpacked**, and select the repository folder.
- **Firefox:** copy `manifest-firefox.json` over `manifest.json`, open
  `about:debugging`, choose **This Firefox**, click **Load Temporary Add-on**,
  and select `manifest.json`. Do not commit this change.

Reload the extension after editing files.

## Testing

There are no automated tests. Before submitting a change, check in Chrome and
Firefox that you can:

- Save, open, update, edit, reorder, and delete tab sets.
- Open a set and keep the current pinned tabs, and undo it.
- Undo after replacing pinned tabs that are not in any set.
- Turn **Autoload** on for one and for several sets, and restart the browser.
- Export and import tab sets: with an empty list, adding to the list, with
  repeated names, and replacing the list.
- Use the popup and the import page with the **System**, **Light**, and **Dark**
  themes.

Opening a set can replace the pinned tabs in the current window, so use a separate
browser profile for testing.

## Translations

Texts are in `_locales/<language>/messages.json`. English (`en`) is the
reference, and any text missing in another language is shown in English.

- **To fix a translation,** edit the `message` of the text. Keep `$1`, `$2`, and
  so on, which are replaced with values.
- **To add a language,** copy `_locales/en` to a new folder, translate it, and add
  the language to `LANGUAGES` in `js/i18n.js`. Texts that depend on a number end
  in `_one`, `_few`, `_many`, or `_other`. Use the forms your language needs.

Most translations have not been reviewed by a native speaker yet, so corrections
are very welcome.

## Packages

To create the packages for the stores, with Node.js installed, run:

```bash
bash create_deploy_files.sh
```

They are created in the `deploy` folder from the local files.

## Issues and Pull Requests

For bug reports, include the extension version, browser and version, operating
system, steps to reproduce, and the expected and actual behavior. The extension
version is shown in **Details** at `chrome://extensions` or `edge://extensions`,
and at `about:addons` in Firefox. Remove private URLs from screenshots and
exported files.

Please open an issue before proposing significant new functionality. Pull
requests should target `main`, focus on one change, and update `CHANGELOG.md`
when users will notice the difference.

## License

Pinned Tab Sets is released under the [MIT License](LICENSE). By contributing,
you agree that your contributions are released under the same license.
