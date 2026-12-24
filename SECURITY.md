# Security

## Report a problem

Please do not open a public issue. Use **Report a vulnerability** on the repository's **Security** tab. Include the steps and, if you can, a small example file without private data.

Only the latest version gets fixes.

## How the app protects people

- **No server.** Dropped files are read in the browser. They leave the computer only when someone saves a web map to their own ArcGIS account.
- **Sign-in** happens in Esri's window with OAuth 2.0. The app never sees a password. The ArcGIS Maps SDK holds the token in browser storage until sign-out or expiry. The app never writes it to exported files.
- **Saving** creates one new private item. The app has no code that edits, deletes or shares existing items.
- **Opened files are untrusted.** Unknown symbol parts and linked pictures are removed, and sizes are limited.
- **A client ID is public** by design. A client secret is not needed and must never be entered or committed.
