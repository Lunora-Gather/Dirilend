import { advise, type Question } from "./advice";

self.onmessage = (event: MessageEvent<Question>) => self.postMessage(advise(event.data));
