# Contributing

Thank you for helping. Small, focused changes are easiest to review.

## Share a look

A look is one small file. You do not need to write code.

1. Style a layer in the studio, then choose **Export**, **Project and look**, **Download look**.
2. Open the file in a text editor. Set `name`, and add these three lines next to it:

   ```json
   "author": "Your name or handle",
   "licence": "CC0-1.0",
   "description": "One sentence about the look.",
   ```

   Allowed licences: `CC0-1.0`, `CC-BY-4.0`, `Apache-2.0`, `MIT`.
3. Save it in the `community` folder with a short name such as `garden-path.json`.
4. Run `npm test`. It checks the credit, the licence, the size and that the look draws.

**Share only your own work.** Do not submit looks that contain symbols from Esri, John Nelson or other published styles. Their terms do not let this project hand them out. For the same reason, never add `.stylx`, `.lyrx` or `.mapx` files.

## Suggest a published ArcGIS style

Add its item ID, title, author and licence to `src/esri/catalog.ts`. Add only the pointer, never the content.

## Change the code

```powershell
npm install
```

```powershell
npm run dev
```

Before you open a pull request:

```powershell
npm run typecheck
```

```powershell
npm test
```

- Keep wording plain. People who are not GIS experts use this app.
- Treat every opened file as untrusted. Symbols must pass through `src/io/cim-import.ts`.
- Never write a sign-in token, key or client secret to a file, a log or a web address.
- Saving to ArcGIS may only add new private items.

By contributing you agree that your work is shared under the Apache License 2.0, or under the licence named in your look file.
