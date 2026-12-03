[Italiano](README.md) · [Tutorial index](../README.en.md)

# Frame with diagonal AB and rotational spring at I

Choose **Models → Frame with diagonal AB and rotational spring at I** or open [modello.json](modello.json). The frame has nine nodes and ten beams. AB is $\sqrt{5}\,b$ long. Its roller at B slides vertically relative to BD. The end of CD slides vertically at D and the end of IG slides horizontally at G. AC is hinged at A, and AF is hinged at F. H and E are pinned supports. The roller at I supplies a vertical reaction.

![Frame, connections and loads](schema.svg)

## Loads and provisional data

The reference values are $b=550$ mm, $F=2510$ N and $k_I=4EJ/b$. The model applies $H_A=-F$, $V_C=-F$, $W_D=-Fb$ and a uniform load of $F/b$ to the left on GE. The trapezium on HF is interpreted as imposed curvature with the wider edge at the top. The photograph cuts off the legend. The calculation assumes uniform $EJ$ and $\theta_{HF}=-Fb/EJ$. To change the coefficients, edit the imposed curvature of HF and the rotational spring at the I end of IG, then select **Solve**.

## Force method

Release the couple $X=W_{IG}$ while retaining the external roller. A positive couple acts counterclockwise on IG at I. In the unit system apply equal and opposite couples on the two sides of the release. Only HF, FI and IG carry bending moment in this system.

With $t=\theta_{HF}EJ/(Fb)$ and $K=k_I b/EJ>0$, compatibility gives

$$
-\frac{13}{36}-\frac{t}{6}
+\left(\frac43+\frac{1}{K}\right)\frac{X}{Fb}=0.
$$

The unit bending moment on HF varies from zero at H to $-1/3$ at F, giving the curvature term $-t/6$. The spring contributes $1/K$ to the flexibility. With $t=-1$ and $K=4$, compatibility gives $-7/36+(19/12)X/(Fb)=0$. The solution is **$X=7Fb/57$**, or approximately **169.54 N·m**. In the internal force diagrams, check that the moment at B, the shear on CD and the axial force on IG are all zero.

![Final diagrams for the initial parameters](diagrammi.svg)
