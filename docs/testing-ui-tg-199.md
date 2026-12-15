# Validació manual de TG-199

Víctor ha provat la web d'administració local connectada a la base de dades
compartida i l'app de la branca amb Expo Go. Ha creat una ocurrència real de
Lluna nova per al 26 de gener de 2028, n'ha editat el consell d'observació i ha
comprovat que el canvi es guardava i es mostrava a l'app. També n'ha comprovat
la publicació i la retirada: l'esdeveniment apareix publicat i desapareix del
calendari d'Expo Go quan es retira. Al final de la prova ha quedat retirat a la
base de dades compartida; la fila es conserva.

S'han comprovat la cerca, els filtres i la presentació en una finestra estreta.
No s'han registrat el navegador, les dimensions, captures ni una comprovació
manual específica dels missatges de validació; cal indicar-ho a la PR. L'app de
TestFlight també ha mostrat la creació i el consell editat, però continuava
mostrant l'esdeveniment retirat: aquesta prova no valida la retirada a stable.

La suite automatitzada de l'admin i les comprovacions de lint, tipus i build es
van executar durant el bloc final. El Quality Gate de Sonar per al codi nou es
comprovarà a la PR.
