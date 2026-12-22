# Changelog

## [1.4.0] - 2026-12-22

### Added

* Added a button to open a tab set and keep the current pinned tabs. Tabs that are already pinned are not opened again, even if their links redirected to another address, and the sets that are open together are marked in the list.
* Added **Undo** after opening a tab set, when pinned tabs that were not in any saved set were replaced, or when tabs were added. It is offered for 10 seconds, while the popup is open.
* Added an edit view to change the name, color, and links of a tab set. An unfinished edit is kept if the popup closes.
* Added an optional color for each tab set.
* Added the number of tabs of each tab set to the list.
* Added a mark on the update button when tabs were pinned or closed since the active tab set was opened or saved. Links that redirect to another address do not count as a change.
* Added a search by name or link.
* **Autoload** can now be turned on for several tab sets, which are opened together in the order of the list. The first one becomes the active set.
* The order of the list, the theme, and the language are now included in browser sync.
* Importing now asks whether to add the tab sets to the list or replace it, with **Undo** after replacing it.
* Added translations to Brazilian Portuguese, Chinese (Simplified), French, German, Italian, Japanese, Korean, Polish, Russian, and Spanish, with a **Language** option in the menu. The browser language is used by default.
* Added a **System** theme option, now the default, which follows the light or dark setting of your device. An existing light or dark choice is kept.
* Added **Report a Bug** to the menu, linking to GitHub Issues.
* Added a confirmation before renaming a tab set to a name that is already in use, so the existing set is not replaced by accident.
* Added a message when a tab set cannot be saved because it is over the browser storage limit.
* Added instructions to the popup for when there are no pinned tabs to save yet.

### Changed

* When adding imported tab sets, the ones already in the list keep their place, and a question is asked before replacing a tab set that has the same name.
* Redesigned the tooltips, which now appear faster, follow the theme, and also work with the keyboard.
* Moved saving to a button next to the title, so the list takes the main place in the popup.
* The popup has a minimum height, so menus and dialogs open over the list without resizing it, and other height changes are animated.
* Redesigned the confirmation dialogs, which now show the name of the tab set. Messages about completed actions no longer need to be closed.
* Removed the version number from the popup. It is shown in the extensions page of the browser.
* Replaced the dark mode toggle with a **System**, **Light**, and **Dark** theme menu.
* Updated the icons to Tabler Icons.
* The popup fade-in no longer waits for scripts to load, and opening the popup now does fewer storage reads and writes.
* Moved the privacy policy to GitHub.

### Fixed

* Fixed tab sets not being saved when the name contained emoji or non-Latin characters, such as Japanese or Cyrillic.
* Fixed pinned tabs being left duplicated when the browser refused to open one of the links of a tab set.
* Fixed unreadable text on the **Import Tab Sets** page in dark mode.
* Fixed the order of the tab sets not being restored when importing in some browsers.

## Earlier versions

Versions 1.3.1 (2025-10-15) and 1.3.5 (2025-10-30) were released before this changelog was started. The dates are from Firefox Add-ons. Compared with the original save-pinned-tabs, they added:

* Dark mode.
* Import and export of tab sets from the popup.
* Reordering of the saved tab sets.
* A welcome page.
