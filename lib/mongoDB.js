import mongoose from 'mongoose'

const COLLECTION = 'data'
const DOCUMENT_ID = 'marin_bot_shared'

export class mongoDB {
  constructor(url) {
    if (typeof url !== 'string' || !/^mongodb(?:\+srv)?:\/\//i.test(url)) {
      throw new Error('Debes proporcionar una URI válida de MongoDB.')
    }
    this.url = url
    this.connection = null
    this.model = null
  }

  async connect() {
    if (this.model && mongoose.connection.readyState === 1) return this.model

    if (!this.connection) {
      this.connection = (async () => {
        if (mongoose.connection.readyState === 0) {
          await mongoose.connect(this.url, { serverSelectionTimeoutMS: 15000 })
        } else if (mongoose.connection.readyState === 2) {
          await mongoose.connection.asPromise()
        }

        const schema = new mongoose.Schema({
          _id: { type: String, required: true },
          data: { type: mongoose.Schema.Types.Mixed, default: {} },
          updatedAt: { type: Date, default: Date.now }
        }, {
          versionKey: false,
          collection: COLLECTION
        })

        this.model = mongoose.models.MarinBotState ||
          mongoose.model('MarinBotState', schema)

        console.log('[Database] Conectado a MongoDB (marin_bot).')
        return this.model
      })().catch(error => {
        this.connection = null
        throw error
      })
    }

    return this.connection
  }

  async read() {
    const Model = await this.connect()
    const document = await Model.findById(DOCUMENT_ID).lean()
    return document?.data && typeof document.data === 'object'
      ? document.data
      : null
  }

  async write(data) {
    const Model = await this.connect()
    await Model.updateOne(
      { _id: DOCUMENT_ID },
      { $set: { data, updatedAt: new Date() } },
      { upsert: true }
    )
    return data
  }

  async disconnect() {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect()
    }
    this.connection = null
    this.model = null
  }
}

export default mongoDB
