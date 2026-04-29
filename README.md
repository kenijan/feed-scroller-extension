
---

## 🧩 Platform Support

| Platform       | Scroll Method                                             | Metadata Captured                      |
|----------------|-----------------------------------------------------------|----------------------------------------|
| YouTube Shorts | Navigation button → ArrowDown key → container scroll       | Title, Creator, Likes, Comments, Duration |
| Instagram Reels| 4‑strategy cascade (Wheel, Touch, Key, Scrollable container) | Creator, Caption, Likes, Duration       |

Uses **multiple fallback strategies** per platform so it stays robust against DOM changes.

---

## 🧠 How It Works

- The panel is rendered in a **Shadow DOM** — CSS is completely isolated from the host page.  
- A **MutationObserver** detects SPA navigation changes (no page reload needed).  
- The **video‑end engine** polls for the active `<video>` element and listens to `timeupdate`/`ended` events.  
- The automation timer loops safely and respects pause/stop states.  
- All metadata extraction uses multi‑selector queries for resilience against layout updates.

---

## 🔒 Privacy & Permissions

| Permission    | Purpose                                           |
|---------------|---------------------------------------------------|
| `activeTab`   | Access current tab to inject content script       |
| `scripting`   | Programmatically inject `content.js`              |
| `storage`     | Save theme preference (`localStorage` fallback)   |
| `tabs`        | Open YT/IG links from popup                       |
| `host_permissions` | Needed to run on `youtube.com/shorts/*` and `instagram.com/*` |

**All data stays local** — nothing is sent to external servers.  
Requests are only made to Google Fonts for the Inter & JetBrains Mono fonts (optional, local fallback works).

---

## 🎨 Design

FeedScroller v3 uses a premium **Glass‑Neo** design system:

- **Semi‑transparent surfaces** with backdrop blur (glassmorphism)  
- **Spring‑based animations** for touches, hovers, and state transitions  
- **Dark / Light themes** that follow your system preference, with a manual toggle  
- **Floating ambient orbs** in the popup for a cinematic feel  
- **Professional typography** (Inter + JetBrains Mono)

---

## 🛠️ Troubleshooting

**Panel doesn’t appear?**  
- Make sure you’re on `youtube.com/shorts/...` or `instagram.com/reels/...` (any Instagram page works).  
- Click the toolbar icon and choose “OPEN FLOATING PANEL”.  
- If still missing, reload the page and try again.

**Extension won’t load?**  
- Verify the `manifest.json` is present and valid.  
- Check that all file names match (case‑sensitive).  
- Remove any old versions from Chrome and reload the unpacked folder.

---

## 📝 Changelog

**v3.0.0** — *Complete Visual Overhaul*  
- New Glass‑Neo design with spring animations  
- Redesigned popup with ambient orbs  
- Enhanced dark/light theme support  
- Polished pill badge & countdown ring  
- Retained all automation logic from v1

---
# 1. Clone the repository
git clone https://github.com/kenijan/feed-scroller-extension.git

# 2. Move into the extension folder
cd feed-scroller-extension

# 3. Replace / create the README.md with the one provided
#    (copy the full README.md content into a file named README.md, or use:
echo "Paste the entire README.md content here" > README.md)
## 📄 License

MIT — feel free to use, modify, and share.
