// EP-14 (DT00-17) : une balise CSP ne permet pas frame-ancestors ; la page ne s'affiche que seule
if (top !== self) top.location = self.location;
