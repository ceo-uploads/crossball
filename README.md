# Cross Ball

```
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

## Assets (auto-discovered, just drop files in)
- `src/assets/profile_image/`      stock profile pictures
- `src/assets/profile_cover/`      GIF circular frames
- `src/assets/site_images_to_use/` parallax images. Special names: `logo.*` (header/QR logo),
  `rank_1.gif`..`rank_3.gif`, `rank_7.gif`..`rank_10.gif` (ranking frames), `match.gif` (match pop-up)
- `src/assets/trionda_color.jpg`  Trionda texture used on the animated homepage football.

## Merchant numbers
Edit the `ch` object at the top of `deposit()` in `src/main.js`.

## RTDB layout
- **A**: `mobile_index/{mobile}=uid`, `credentials/{uid}`, `profiles/{uid}`, `wallets/{uid}/balance`,
  `userPayments/{uid}/{id}`, `payments/{id}` (admin queue)
- **B**: `Tournament_Information/tournaments/{tid}`: `name, capacity, entryFee, startDate, endDate, status (Starting|Ongoing|Completed),
  prizes{1:..,2:..}, league{name,logo,teamsUrl}, teams[] (fallback), rules[], result{status,winner,runnersUp,third,fourth},
  groups{A:[uid,..]}, matches{id:{stage:group|semi|final,group,a,b,status}}` and `Site_information/{totalTournaments,totalMatches,totalGoals,totalPlayers}`
- **C**: `ranking/{uid}`

Admins create tournaments, groups and matches directly in the RTDB console and approve payments by
setting `payments/{id}/status`, `userPayments/{uid}/{id}/status`, and incrementing `wallets/{uid}/balance`.

## Admin panel
Open `/admin/` (dev: http://localhost:5173/admin/). Passkey is checked against the SHA-256 hash in `VITE_ADMIN_HASH`
(hash of `crossball-admin:<passkey>`). To change it: `printf 'crossball-admin:NEWKEY' | sha256sum`.
Admin writes `Tournament_Information/cards/{id}` (a light summary the public site lists) and `userIndex/{uid}/{tid}`, so keep edits inside the panel.
National teams are grouped by continent. International league teams and badges come from TheSportsDB; set `VITE_THESPORTSDB_KEY` in `.env` for a full team catalog. The public test key is a limited fallback.

## Speed
- Static JPEG/PNG and similar images are resized and converted at build time.
- Animated GIF and WebP assets are passed through unchanged so their frames remain animated. Run `npm run optimize` to shrink heavy GIFs to animated WebP (originals go to `gif_originals/`).
- three.js, OCR, QR and compression libraries only load when needed.
