# How Singlepath orders areas

Why does [Bloom](../fixtures/bloom.svg) start at the top and go clockwise, while four squares start at the upper left? Both layouts have evenly spaced centers on a circle. The difference is where the four squares sit relative to twelve o’clock.

Open [How sorting works](https://litomore.github.io/singlepath/#how-sorting-works) to follow the six steps below in the web editor. Select a shape to inspect its coordinates. **Show math** works through the selected shape. All examples use a 24 × 24 canvas. Values shown here are rounded after calculation.

```text
           Bloom                    Grid

             1
        12       2                1      2
     11             3
    10       C       4               C
      9             5
         8       6                3      4
             7
```

The [area splitter](specification.md#splitting-and-ordering-areas) supplies one path per filled island, including its holes. Holes determine grouping and stay in the parent path. Only filled areas receive numbers.

## Which points are sorted together?

Apply the six steps independently to each group. Start with the top-level filled areas. After visiting a filled area, order its occupied holes, then visit the filled areas directly inside each hole in turn. Auto can choose reading order for the holes and clockwise order for the contents of one hole. A group of one needs no comparison.

## 1. Centroids

Represent each area by the balance point of a uniform sheet cut to its shape. This makes a petal’s wide end count more than its narrow tip. A centroid can fall inside a hole or outside a concave shape.

For measurement, [the contour code](../scripts/winding.ts) samples each quadratic or cubic Bézier at 12 equal parameter intervals, $t = k/12$ for $k = 0,\ldots,12$. It keeps straight edges as they are and closes each contour. The exported path retains its curves.

For an edge from $V_i=(x_i,y_i)$ to $V_{i+1}$, join the endpoints to the origin. Twice the signed area of this triangle is the cross product

$$
s_i = x_i y_{i+1} - x_{i+1} y_i.
$$

The triangle has signed area $s_i/2$ and centroid $(V_i+V_{i+1})/3$. Multiply these together, add over all edges, then divide by the total signed area $A$. This gives the factor of six in the centroid formula.

$$
A = \frac{1}{2}\sum_i s_i
\qquad
P = \frac{\sum_i (V_i+V_{i+1})s_i}{6A}.
$$

Sum each contour separately, closing its last edge back to its first vertex. Outer edges and hole edges wind in opposite directions, so holes subtract from both the area and the weighted sum.

When sorting occupied holes, apply the same formula to each hole contour alone. Reversing the winding changes the signs of both the numerator and denominator, leaving the centroid unchanged. Moving an island within its hole therefore keeps the hole’s position in the sequence fixed.

**Bloom.** The petal immediately clockwise from the top has 38 sampled edges. Its area is about 28.278 square units. The two components of the weighted sum give

$$
P \approx \frac{(2732.445,\ 829.604)}{169.665}
  \approx (16.105,\ 4.890).
$$

## 2. Center

For the current group $G$, let $n = |G|$ count its areas or its occupied holes. Take the mean of their centroids. Recompute this center for each new group.

$$
C(G) = (C_x,C_y) = \frac{1}{n}\sum_{j=1}^{n}P_j.
$$

Within one shape, filled area determines the balance point. Across shapes, each centroid gets one vote. This keeps the larger bottom-right square in **Grid** from pulling the center toward itself. Translating the entire icon moves $C$ by the same amount, leaving relative distances and angles unchanged.

## 3. Radii

Measure the distance from each centroid $P_j=(x_j,y_j)$ to $C$.

$$
r_j = \sqrt{(x_j-C_x)^2 + (y_j-C_y)^2}
\qquad
\bar r_{\mathrm{all}} = \frac{1}{n}\sum_j r_j.
$$

Classify a point as central if $r_j < 0.20 \cdot \bar r_{\mathrm{all}}$. Equality puts it on the outside. If all points coincide, use reading order. Otherwise, keep $C$ fixed and recompute the mean radius using only the $m$ outer points.

$$
R = \frac{1}{m}\sum_{j\ \mathrm{outer}} r_j.
$$

**Bloom.** With $C \approx (12,12)$, the second petal has $r \approx \sqrt{4.105^2+7.110^2} \approx 8.21$. In **With center**, the extra disk falls inside the central cutoff. The outer mean still uses the twelve petals.

## 4. Angles

SVG coordinates increase rightward and downward. Take the rightward component as the first argument to **atan2** and the upward component as the second. This places zero at the top, with angles increasing clockwise.

$$
\theta_j = \mathrm{atan2}(x_j-C_x,\ C_y-y_j).
$$

The implementation uses radians. Multiply by $180/\pi$ for degrees. For display, add 360° to negative values. The second petal gives $\mathrm{atan2}(4.105,7.110)\approx 30^\circ$.

Sort outer points by increasing angle, breaking exact angle ties by increasing radius. Include the gap from the last point back to the first by extending the sequence one turn.

$$
\theta_{m+1}=\theta_1+2\pi
\qquad
\Delta_i=\theta_{i+1}-\theta_i
\qquad
\delta=\frac{2\pi}{m}.
$$

Here $\delta$ is the ideal gap. From 330° to 0° the gap is $360^\circ+0^\circ-330^\circ=30^\circ$, just like the other eleven gaps in an ideal twelve-petal ring.

## 5. Check the layout

Auto looks at the **largest** relative error in radius and in angular spacing. This lets a single misplaced point affect the decision even when the average looks good.

$$
E_r = \max_i \left|\frac{r_i}{R}-1\right|
\qquad
E_\theta = \max_i \left|\frac{\Delta_i}{\delta}-1\right|.
$$

The following cutoffs are heuristics for visual ordering. The [implementation](../scripts/area-order.ts) and editor use the same checks.

| Check | Condition for clockwise order |
| --- | --- |
| Group size | At least four outer points and at most one central point |
| Outer radii | $E_r \le 0.12$ |
| Angular gaps | $E_\theta \le 0.25$ |
| Exactly four outer points | At least one point within 18° of the top, inclusive |

All applicable checks must pass. Otherwise Auto uses reading order. At twelve points the ideal gap is 30°, so each gap may range from 22.5° to 37.5°.

### Why the grid uses rows

The four centroids are $(7,7)$, $(17,7)$, $(7,17)$ and $(17,17)$. Their center is $(12,12)$. All four radii equal $\sqrt{50}$ and every gap is 90°. Both errors are zero.

The nearest point is 45° from the top. For four points, the allowed distance is 20% of one ideal gap, or $0.20 \times 90^\circ = 18^\circ$. The grid fails this check. Rotate those four centers by 45° so one sits directly above $C$ and the same radii and gaps now give clockwise order.

### When moving one dot changes the result

Try **Move a dot → Check**. Moving the top dot down by $d$ moves the mean center down by $d/8$. Its radius therefore shrinks by $7d/8$. The other seven radii change too, so the test must recompute $R$.

| Inward shift | Top radius | Mean outer radius | Largest radius error | Largest gap error | Auto |
| --- | ---: | ---: | ---: | ---: | --- |
| 1.25 | 6.9061 | 7.8445 | 11.96% | 1.79% | Clockwise |
| 1.30 | 6.8623 | 7.8383 | 12.45% | 1.86% | Reading order |

At 1.30 the top dot gives $|6.8623/7.8383-1|\approx 0.1245$. Only the radius error crosses its limit. The 12% limit applies to the relative error after moving the center, so the shift that triggers a change depends on the layout.

## 6. Order the areas

**Clockwise and counterclockwise.** Use the signed angles from **atan2** to find the smallest absolute angle $a$. Among points with $|\theta_i| \le a + 0.02 \cdot \delta$, take the last in ascending angle order. This favors the right side of twelve o’clock in a near tie. For Bloom the tolerance is 0.6°. Follow the requested direction, wrap around once, then append central points in reading order. Explicit circular orders skip the regularity checks in step 5.

**Reading order.** Sort by increasing $y$, breaking ties by $x$. The highest remaining centroid anchors a row. Let $h$ be the height of the anchor’s sampled contour. For a filled area, use its outer contour. For a hole, use the hole contour itself. Include every subsequent centroid satisfying

$$
y_j - y_{\mathrm{anchor}} \le 0.40 \cdot h.
$$

Sort that row by $x$, then $y$, then internal area or contour ID. Repeat with the remaining points. The anchor stays fixed. If the anchor has height 5 and the centroid y-coordinates are 4, 6 and 8, the first row ends at 6. Comparing each point only to its immediate predecessor would incorrectly chain all three into one row.

**Split order** in the guide shows the sequence before visual ordering. The splitter processes larger contours first to identify holes. Tiny area differences between nearly identical petals can therefore scatter the initial numbers. The public choices are `auto`, `clockwise`, `counterclockwise` and `reading`. See the [API examples](../README.md#style-disconnected-areas) and [ordering tests](../test/areas.test.ts).
