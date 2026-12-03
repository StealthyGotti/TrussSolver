[English](README.en.md) · [Indice](../README.md)

# Telaio con diagonale AB e molla in I

Apri **Modelli → Telaio con diagonale AB e molla in I**, oppure carica [modello.json](modello.json). Lo schema ha nove nodi e dieci travi. La diagonale AB ha lunghezza $\sqrt{5}\,b$. Il carrello alla sua estremità B scorre verticalmente rispetto al montante BD. In D l’estremo di CD può scorrere verticalmente e in G quello di IG può scorrere orizzontalmente. In A la cerniera appartiene ad AC e in F ad AF. H ed E sono cerniere a terra e I è un carrello a reazione verticale.

![Telaio, collegamenti e carichi](schema.svg)

## Carichi e dati da confermare

I dati di riferimento sono $b=550$ mm, $F=2510$ N e $k_I=4EJ/b$. Il modello applica $H_A=-F$, $V_C=-F$, $W_D=-Fb$ e un carico uniforme su GE diretto verso sinistra, di intensità $F/b$. Il segno su HF è interpretato come una curvatura impressa, con il lato più largo del trapezio in alto. La legenda è tagliata. Il calcolo assume $EJ$ uniforme e $\theta_{HF}=-Fb/EJ$.

Per usare altri coefficienti, seleziona **HF → Deformazioni impresse → θ** e **IG → Molle rotazionali agli estremi → k in I**. Poi premi **Calcola**. Le azioni sono espresse in $F$ e $Fb$, con $Fb=1380{,}5$ N·m.

## Calcolo con il metodo delle forze

Scegli come incognita $X=W_{IG}$, positiva in senso antiorario sull’estremità I della trave IG. Nella principale rilascia la coppia in I mantenendo il carrello esterno. Nel servizio applica una coppia unitaria sulle due facce del rilascio, con versi opposti. Solo HF, FI e IG hanno momento di servizio diverso da zero.

Indica con $t=\theta_{HF}EJ/(Fb)$ e $K=k_I b/EJ$ i coefficienti delle proprietà. Con $K>0$, l’equazione di congruenza normalizzata è

$$
-\frac{13}{36}-\frac{t}{6}
+\left(\frac43+\frac{1}{K}\right)\frac{X}{Fb}=0.
$$

Il termine $-t/6$ viene dalla curvatura impressa su HF, dove il momento unitario va da zero in H a $-1/3$ in F. Il termine $1/K$ viene dalla deformabilità della molla. Con $t=-1$ e $K=4$ la congruenza diventa $-7/36+(19/12)X/(Fb)=0$. Si ottiene **$X=7Fb/57$**, pari a circa **169,54 N·m**. In **Azioni interne** puoi confrontare i tre stati. Il momento si annulla in B, il taglio è nullo su CD e lo sforzo normale è nullo su IG.

![Diagrammi finali per i valori iniziali dei parametri](diagrammi.svg)
