# SpecRank Extension

## Load

1. Open Chrome/Edge extensions page.
2. Enable Developer mode.
3. Click "Load unpacked" and select the `extension/` folder.

## Use (Batch)

1. Open a Taobao/Tmall **list page** (first page only).
2. Click the extension icon.
3. Set max items + delay.
4. Click "批量采集列表页".
5. After done, click "下载CSV" (Excel compatible).

## Use (Single detail page)

1. Open a Taobao/Tmall **product detail** page.
2. Click "采集当前详情" to add one row.

## FAQ

- **Only first page**: the batch collector only uses the current list page, no pagination.
- **Price missing**: price may be loaded dynamically; refresh the page and retry.
- **Why CSV**: CSV opens in Excel directly; this avoids extra dependencies.
- **Permissions**: uses `activeTab`, `scripting`, `tabs`, `storage`, `downloads` and taobao/tmall host permissions.
- **Debugging**: open the extension popup, right click -> Inspect to see logs.
