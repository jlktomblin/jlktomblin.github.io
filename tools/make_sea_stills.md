# The still first frame of the sea (assets/sea)

`demos.html` shows one of these pictures while the live sea is being built. Each is the sea's own first frame.
Make them again whenever the look of stop 0 changes in `js/sea.js` or `js/isles.js`.

1. Open `demos.html` at the size in the table, at a device pixel ratio of 1, scrolled to the top.
2. Before the page runs, wrap `WebGL2RenderingContext.prototype.drawArrays` and call `toDataURL()` on `#sea` after the third call. That is the first full frame.
3. Save it as lossless WebP. The size and media query for each file are in `css/sea.css`.

| file | window |
|---|---|
| w660, w780, w900, w1080 | 1920 wide, that height |
| w1300 | 2560 x 1300 |
| t760, t880 | 440 wide, that height, phone |
| t1180 | 1024 x 1180 |
