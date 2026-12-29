# SuperNote Plugin - Link2LastOpenPage
A plugin for Supernote devices, that makes link to the last open page of another Note, instead of a fixed page

-----------

Link2LastOpenPage is a plugin for the **Supernote** that lets you attach a link to a selected area of handwriting or content using the device's lasso selection.

Choose a destination `.note` file from the plugin's built-in file browser and create the link. When the link is opened, the plugin's navigation logic is designed to take you to the destination note's ** last open page**, rather than relying on a page number stored when the link was created. This means the destination dynamically can change after the link has been made.

The destination picker runs inside the plugin interface so that choosing a file does not intentionally replace the active lasso selection.

## AI-assisted development

This project has been **coded with the assistance of AI**. The source code and changes should be reviewed and tested by users and contributors; AI assistance does not imply that every feature has been independently verified on every device or firmware version.

## Feedback and contributions

Feedback, bug reports, ideas, and contributions are welcome. If you encounter a problem, please include:

- Your Supernote device model and firmware version.
- The plugin version.
- The steps needed to reproduce the issue.
- Any relevant diagnostic log or error message (remove personal information before sharing).

Pull requests and suggestions for improvements are welcome. Please describe the change and, where possible, include details of how it was tested.

## Status

The project is intended for Supernote devices that support its plugin runtime. Compatibility and behaviour should be verified on the target device and firmware. In particular, test link creation and navigation on your own notes before relying on it for important documents.
