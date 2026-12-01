def line(text, x, y, w=300, h=40, conf=0.9, angle=0):
    """Fixed OCR line fixture: axis-aligned box at (x, y) of size w x h (for angle != 0 the box is h wide, w tall)."""
    bw, bh = (w, h) if angle == 0 else (h, w)
    return dict(text=text, conf=conf, angle=angle, box=[[x, y], [x + bw, y], [x + bw, y + bh], [x, y + bh]])
