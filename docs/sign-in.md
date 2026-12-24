# Set up ArcGIS sign-in

Sign-in is optional. Everything public works without it. It adds *My content*, *My groups*, private layers and **Save new web map**.

Each copy of the app needs its own client ID. You need an ArcGIS account that may create items.

1. In ArcGIS, open **Content**, **New item**, **Developer credentials**, and choose **OAuth 2.0**.
2. Add these redirect addresses. Replace the first part with the address where your copy runs.

   | Where | Addresses |
   |---|---|
   | On your computer | `http://localhost:5173` and `http://localhost:5173/oauth-callback.html` |
   | On a website | `https://example.com` and `https://example.com/studio/oauth-callback.html` |

3. Copy the **client ID**. Ignore the client secret. This app does not use it, and it must stay private.

## Use the client ID

- **Just for you:** open the account button at the top right, then **Sign-in settings**, and paste it.
- **For everyone who uses your copy:** copy `.env.example` to `.env.local`, fill it in, and build again.

For ArcGIS Enterprise, create the credentials in your own portal and use its address, for example `https://gis.example.com/portal`. That portal must allow requests from the address of your copy.

## If it does not work

| You see | Try |
|---|---|
| "Invalid redirect_uri" | The addresses in step 2 must match exactly, including `http` or `https` and the port |
| No window opens | Allow pop-up windows for this site |
| Signed in, but a layer will not open | Your account needs access to that layer |
