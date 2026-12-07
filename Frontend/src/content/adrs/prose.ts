// Blueprint 05 (prosa por idioma, lado a lado) y 10 §Formato: la prosa de cada ADR, por slug. Solo la
// importan los loaders (corren en el build): la prosa de un `draft` nunca entra al cliente, y el
// postbuild falla si su ruta o su título aparecen en el build (scripts/lib/draft-leaks.ts).
import type { AdrProse, Localized } from '../schema'
import { en as en0001 } from './0001/en'
import { es as es0001 } from './0001/es'
import { en as en0002 } from './0002/en'
import { es as es0002 } from './0002/es'
import { en as en0003 } from './0003/en'
import { es as es0003 } from './0003/es'
import { en as en0004 } from './0004/en'
import { es as es0004 } from './0004/es'
import { en as en0005 } from './0005/en'
import { es as es0005 } from './0005/es'
import { en as en0006 } from './0006/en'
import { es as es0006 } from './0006/es'
import { en as en0007 } from './0007/en'
import { es as es0007 } from './0007/es'
import { en as en0008 } from './0008/en'
import { es as es0008 } from './0008/es'
import { en as en0009 } from './0009/en'
import { es as es0009 } from './0009/es'
import { en as en0010 } from './0010/en'
import { es as es0010 } from './0010/es'
import { en as en0011 } from './0011/en'
import { es as es0011 } from './0011/es'
import { en as en0012 } from './0012/en'
import { es as es0012 } from './0012/es'
import { en as en0013 } from './0013/en'
import { es as es0013 } from './0013/es'

/** Prosa de cada ADR en los dos idiomas. Un slug de index.ts sin su prosa lo detecta adrs.test.ts. */
export const adrProse: Readonly<Record<string, Localized<AdrProse>>> = {
  '0001': { es: es0001, en: en0001 },
  '0002': { es: es0002, en: en0002 },
  '0003': { es: es0003, en: en0003 },
  '0004': { es: es0004, en: en0004 },
  '0005': { es: es0005, en: en0005 },
  '0006': { es: es0006, en: en0006 },
  '0007': { es: es0007, en: en0007 },
  '0008': { es: es0008, en: en0008 },
  '0009': { es: es0009, en: en0009 },
  '0010': { es: es0010, en: en0010 },
  '0011': { es: es0011, en: en0011 },
  '0012': { es: es0012, en: en0012 },
  '0013': { es: es0013, en: en0013 },
}
