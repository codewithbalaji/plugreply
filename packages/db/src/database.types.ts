
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "accounts": {
                  Row: {
                    "alert_settings": NonNullable<Json>,"answer_uses": (string)[],"chats_kept_until": string | null,"created_at": string,"deleted_at": string | null,"id": string,"let_in_at": string | null,"name": string,"owner_user_id": string,"pdf_uses": (string)[],"period_anchor": string,"plan_expires_at": string | null,"plan_id": string,"plan_source": string,"updated_at": string,"welcome_uses": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "alert_settings"?: NonNullable<Json>,"answer_uses"?: (string)[],"chats_kept_until"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"let_in_at"?: string | null,"name"?: string,"owner_user_id": string,"pdf_uses"?: (string)[],"period_anchor"?: string,"plan_expires_at"?: string | null,"plan_id"?: string,"plan_source"?: string,"updated_at"?: string,"welcome_uses"?: (string)[]
                  }
                  Update: {
                    "alert_settings"?: NonNullable<Json>,"answer_uses"?: (string)[],"chats_kept_until"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"let_in_at"?: string | null,"name"?: string,"owner_user_id"?: string,"pdf_uses"?: (string)[],"period_anchor"?: string,"plan_expires_at"?: string | null,"plan_id"?: string,"plan_source"?: string,"updated_at"?: string,"welcome_uses"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "accounts_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"alerts": {
                  Row: {
                    "account_id": string,"attempts": number,"bot_id": string | null,"created_at": string,"dedupe_key": string,"fresh_until": string,"id": string,"kind": string,"last_error": string | null,"queued_at": string | null,"sent_at": string | null,"status": string,"try_after": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"attempts"?: number,"bot_id"?: string | null,"created_at"?: string,"dedupe_key": string,"fresh_until"?: string,"id"?: string,"kind": string,"last_error"?: string | null,"queued_at"?: string | null,"sent_at"?: string | null,"status"?: string,"try_after"?: string
                  }
                  Update: {
                    "account_id"?: string,"attempts"?: number,"bot_id"?: string | null,"created_at"?: string,"dedupe_key"?: string,"fresh_until"?: string,"id"?: string,"kind"?: string,"last_error"?: string | null,"queued_at"?: string | null,"sent_at"?: string | null,"status"?: string,"try_after"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "alerts_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "alerts_bot_id_fkey"
      columns: ["bot_id"]
isOneToOne: false
      referencedRelation: "bots"
      referencedColumns: ["id"]
    }
                  ]
                },"billing_accounts": {
                  Row: {
                    "account_id": string,"checkout_at": string | null,"checkout_plan_id": string | null,"checkout_url": string | null,"customer_id": string,"subscription_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"checkout_at"?: string | null,"checkout_plan_id"?: string | null,"checkout_url"?: string | null,"customer_id": string,"subscription_id"?: string | null
                  }
                  Update: {
                    "account_id"?: string,"checkout_at"?: string | null,"checkout_plan_id"?: string | null,"checkout_url"?: string | null,"customer_id"?: string,"subscription_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "billing_accounts_account_id_fkey"
      columns: ["account_id"]
isOneToOne: true
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "billing_accounts_checkout_plan_id_fkey"
      columns: ["checkout_plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "billing_accounts_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    }
                  ]
                },"bots": {
                  Row: {
                    "account_id": string,"allowed_domains": (string)[],"confirmed_at": string | null,"confirmed_by": string | null,"confirmed_url": string | null,"created_at": string,"deleted_at": string | null,"first_seen_at": string | null,"id": string,"languages": (string)[],"last_seen_at": string | null,"look": NonNullable<Json>,"name": string,"public_key": string,"rules": NonNullable<Json>,"status": string,"store_name": string,"updated_at": string,"website_url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"allowed_domains"?: (string)[],"confirmed_at"?: string | null,"confirmed_by"?: string | null,"confirmed_url"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"first_seen_at"?: string | null,"id"?: string,"languages"?: (string)[],"last_seen_at"?: string | null,"look"?: NonNullable<Json>,"name": string,"public_key"?: string,"rules"?: NonNullable<Json>,"status"?: string,"store_name": string,"updated_at"?: string,"website_url": string
                  }
                  Update: {
                    "account_id"?: string,"allowed_domains"?: (string)[],"confirmed_at"?: string | null,"confirmed_by"?: string | null,"confirmed_url"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"first_seen_at"?: string | null,"id"?: string,"languages"?: (string)[],"last_seen_at"?: string | null,"look"?: NonNullable<Json>,"name"?: string,"public_key"?: string,"rules"?: NonNullable<Json>,"status"?: string,"store_name"?: string,"updated_at"?: string,"website_url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bots_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"chunks": {
                  Row: {
                    "account_id": string,"bot_id": string,"chunk_index": number,"content": string,"created_at": string,"embedding": unknown,"embedding_model": string,"fts": unknown,"heading": string | null,"id": number,"source_id": string,"token_count": number,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"bot_id": string,"chunk_index": number,"content": string,"created_at"?: string,"embedding": unknown,"embedding_model": string,"fts"?: never,"heading"?: string | null,"id"?: never,"source_id": string,"token_count": number,"url"?: string | null
                  }
                  Update: {
                    "account_id"?: string,"bot_id"?: string,"chunk_index"?: number,"content"?: string,"created_at"?: string,"embedding"?: unknown,"embedding_model"?: string,"fts"?: never,"heading"?: string | null,"id"?: never,"source_id"?: string,"token_count"?: number,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "chunks_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "chunks_bot_id_fkey"
      columns: ["bot_id"]
isOneToOne: false
      referencedRelation: "bots"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "chunks_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "sources"
      referencedColumns: ["id"]
    }
                  ]
                },"conversations": {
                  Row: {
                    "account_id": string,"bot_id": string,"id": string,"is_preview": boolean,"last_message_at": string,"page_url": string | null,"started_at": string,"unanswered_count": number,"visitor_id": string,"visitor_message_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"bot_id": string,"id"?: string,"is_preview"?: boolean,"last_message_at"?: string,"page_url"?: string | null,"started_at"?: string,"unanswered_count"?: number,"visitor_id": string,"visitor_message_count"?: number
                  }
                  Update: {
                    "account_id"?: string,"bot_id"?: string,"id"?: string,"is_preview"?: boolean,"last_message_at"?: string,"page_url"?: string | null,"started_at"?: string,"unanswered_count"?: number,"visitor_id"?: string,"visitor_message_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversations_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_bot_id_fkey"
      columns: ["bot_id"]
isOneToOne: false
      referencedRelation: "bots"
      referencedColumns: ["id"]
    }
                  ]
                },"jobs": {
                  Row: {
                    "account_id": string,"bot_id": string,"confirmed_at": string | null,"confirmed_by": string | null,"confirmed_url": string | null,"created_at": string,"done": number,"error": string | null,"error_detail": string | null,"failed": number,"finished_at": string | null,"id": string,"left_out": number,"paused_until": string | null,"pauses": number,"refusals": number,"skipped": number,"started_at": string | null,"status": string,"total": number,"type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"bot_id": string,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"confirmed_url"?: string | null,"created_at"?: string,"done"?: number,"error"?: string | null,"error_detail"?: string | null,"failed"?: number,"finished_at"?: string | null,"id"?: string,"left_out"?: number,"paused_until"?: string | null,"pauses"?: number,"refusals"?: number,"skipped"?: number,"started_at"?: string | null,"status"?: string,"total"?: number,"type": string,"updated_at"?: string
                  }
                  Update: {
                    "account_id"?: string,"bot_id"?: string,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"confirmed_url"?: string | null,"created_at"?: string,"done"?: number,"error"?: string | null,"error_detail"?: string | null,"failed"?: number,"finished_at"?: string | null,"id"?: string,"left_out"?: number,"paused_until"?: string | null,"pauses"?: number,"refusals"?: number,"skipped"?: number,"started_at"?: string | null,"status"?: string,"total"?: number,"type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "jobs_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "jobs_bot_id_fkey"
      columns: ["bot_id"]
isOneToOne: false
      referencedRelation: "bots"
      referencedColumns: ["id"]
    }
                  ]
                },"leads": {
                  Row: {
                    "account_id": string,"bot_id": string,"consent_at": string,"consent_text": string,"conversation_id": string | null,"created_at": string,"email": string | null,"id": string,"name": string | null,"phone": string | null,"tries": number
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"bot_id": string,"consent_at"?: string,"consent_text": string,"conversation_id"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"name"?: string | null,"phone"?: string | null,"tries"?: number
                  }
                  Update: {
                    "account_id"?: string,"bot_id"?: string,"consent_at"?: string,"consent_text"?: string,"conversation_id"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"name"?: string | null,"phone"?: string | null,"tries"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "leads_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_bot_id_fkey"
      columns: ["bot_id"]
isOneToOne: false
      referencedRelation: "bots"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "account_id": string,"answering_since": string | null,"bot_id": string,"client_message_id": string | null,"content": string,"conversation_id": string,"counted": boolean,"created_at": string,"id": number,"latency_ms": number | null,"model": string | null,"outcome": string | null,"question_id": number | null,"role": string,"source_ids": (string)[],"tokens_in": number | null,"tokens_out": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"answering_since"?: string | null,"bot_id": string,"client_message_id"?: string | null,"content": string,"conversation_id": string,"counted"?: boolean,"created_at"?: string,"id"?: never,"latency_ms"?: number | null,"model"?: string | null,"outcome"?: string | null,"question_id"?: number | null,"role": string,"source_ids"?: (string)[],"tokens_in"?: number | null,"tokens_out"?: number | null
                  }
                  Update: {
                    "account_id"?: string,"answering_since"?: string | null,"bot_id"?: string,"client_message_id"?: string | null,"content"?: string,"conversation_id"?: string,"counted"?: boolean,"created_at"?: string,"id"?: never,"latency_ms"?: number | null,"model"?: string | null,"outcome"?: string | null,"question_id"?: number | null,"role"?: string,"source_ids"?: (string)[],"tokens_in"?: number | null,"tokens_out"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_bot_id_fkey"
      columns: ["bot_id"]
isOneToOne: false
      referencedRelation: "bots"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["id"]
    }
                  ]
                },"owner_yeses": {
                  Row: {
                    "account_id": string,"created_at": string,"id": number,"is_yes": boolean,"terms_version": string | null,"what": string,"words": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"created_at"?: string,"id"?: never,"is_yes": boolean,"terms_version"?: string | null,"what": string,"words": string
                  }
                  Update: {
                    "account_id"?: string,"created_at"?: string,"id"?: never,"is_yes"?: boolean,"terms_version"?: string | null,"what"?: string,"words"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "owner_yeses_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"plans": {
                  Row: {
                    "auto_relearn": string,"has_alerts": boolean,"has_insights": boolean,"history_days": number,"id": string,"is_active": boolean,"languages": (string)[],"max_ai_a_day": number,"max_bots": number,"max_faqs": number,"max_pages": number,"max_pdfs": number,"messages_per_month": number,"name": string,"price_inr_paise": number,"show_powered_by": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "auto_relearn": string,"has_alerts": boolean,"has_insights": boolean,"history_days": number,"id": string,"is_active"?: boolean,"languages": (string)[],"max_ai_a_day"?: number,"max_bots": number,"max_faqs": number,"max_pages": number,"max_pdfs": number,"messages_per_month": number,"name": string,"price_inr_paise": number,"show_powered_by": boolean
                  }
                  Update: {
                    "auto_relearn"?: string,"has_alerts"?: boolean,"has_insights"?: boolean,"history_days"?: number,"id"?: string,"is_active"?: boolean,"languages"?: (string)[],"max_ai_a_day"?: number,"max_bots"?: number,"max_faqs"?: number,"max_pages"?: number,"max_pdfs"?: number,"messages_per_month"?: number,"name"?: string,"price_inr_paise"?: number,"show_powered_by"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"product_events": {
                  Row: {
                    "account_id": string,"bot_id": string | null,"created_at": string,"id": number,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"bot_id"?: string | null,"created_at"?: string,"id"?: never,"name": string
                  }
                  Update: {
                    "account_id"?: string,"bot_id"?: string | null,"created_at"?: string,"id"?: never,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_events_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"removed_files": {
                  Row: {
                    "account_id": string,"created_at": string,"file_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"created_at"?: string,"file_key": string
                  }
                  Update: {
                    "account_id"?: string,"created_at"?: string,"file_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "removed_files_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"sign_up_rules": {
                  Row: {
                    "everybody_waits": boolean,"id": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "everybody_waits"?: boolean,"id"?: boolean
                  }
                  Update: {
                    "everybody_waits"?: boolean,"id"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"sources": {
                  Row: {
                    "account_id": string,"bot_id": string,"content_hash": string | null,"created_at": string,"faq_answer": string | null,"faq_question": string | null,"file_key": string | null,"file_size": number | null,"id": string,"job_id": string | null,"last_learned_at": string | null,"left_out": (string)[],"priority": number,"status": string,"status_reason": string | null,"title": string | null,"type": string,"updated_at": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"bot_id": string,"content_hash"?: string | null,"created_at"?: string,"faq_answer"?: string | null,"faq_question"?: string | null,"file_key"?: string | null,"file_size"?: number | null,"id"?: string,"job_id"?: string | null,"last_learned_at"?: string | null,"left_out"?: (string)[],"priority"?: number,"status"?: string,"status_reason"?: string | null,"title"?: string | null,"type": string,"updated_at"?: string,"url"?: string | null
                  }
                  Update: {
                    "account_id"?: string,"bot_id"?: string,"content_hash"?: string | null,"created_at"?: string,"faq_answer"?: string | null,"faq_question"?: string | null,"file_key"?: string | null,"file_size"?: number | null,"id"?: string,"job_id"?: string | null,"last_learned_at"?: string | null,"left_out"?: (string)[],"priority"?: number,"status"?: string,"status_reason"?: string | null,"title"?: string | null,"type"?: string,"updated_at"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sources_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sources_bot_id_fkey"
      columns: ["bot_id"]
isOneToOne: false
      referencedRelation: "bots"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sources_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"subscriptions": {
                  Row: {
                    "account_id": string,"cancel_at_end": boolean,"created_at": string,"ends_at": string,"id": string,"is_paid": boolean,"looked_at": string,"next_plan_at": string | null,"next_plan_id": string | null,"paid_until": string | null,"plan_id": string,"status": string,"unpaid_until": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"cancel_at_end": boolean,"created_at": string,"ends_at": string,"id": string,"is_paid": boolean,"looked_at": string,"next_plan_at"?: string | null,"next_plan_id"?: string | null,"paid_until"?: string | null,"plan_id": string,"status": string,"unpaid_until"?: string | null
                  }
                  Update: {
                    "account_id"?: string,"cancel_at_end"?: boolean,"created_at"?: string,"ends_at"?: string,"id"?: string,"is_paid"?: boolean,"looked_at"?: string,"next_plan_at"?: string | null,"next_plan_id"?: string | null,"paid_until"?: string | null,"plan_id"?: string,"status"?: string,"unpaid_until"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_next_plan_id_fkey"
      columns: ["next_plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"usage": {
                  Row: {
                    "account_id": string,"messages_used": number,"period_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"messages_used"?: number,"period_start": string
                  }
                  Update: {
                    "account_id"?: string,"messages_used"?: number,"period_start"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "usage_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"webhook_events": {
                  Row: {
                    "id": string,"looked_at": string | null,"received_at": string,"result": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"looked_at"?: string | null,"received_at"?: string,"result": string,"type": string
                  }
                  Update: {
                    "id"?: string,"looked_at"?: string | null,"received_at"?: string,"result"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"welcome_answers": {
                  Row: {
                    "account_id": string,"created_at": string,"heard_from": string | null,"kind": string | null,"updated_at": string,"website": string | null,"whatsapp": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"created_at"?: string,"heard_from"?: string | null,"kind"?: string | null,"updated_at"?: string,"website"?: string | null,"whatsapp"?: string | null
                  }
                  Update: {
                    "account_id"?: string,"created_at"?: string,"heard_from"?: string | null,"kind"?: string | null,"updated_at"?: string,"website"?: string | null,"whatsapp"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "welcome_answers_account_id_fkey"
      columns: ["account_id"]
isOneToOne: true
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "account_page_count":
{ Args: { "p_account_id": string }; Returns: number
                           },
"add_event":
{ Args: { "p_account_id": string,"p_bot_id": string,"p_name": string }; Returns: undefined
                           },
"add_pdf":
{ Args: { "p_account_id": string,"p_bot_id": string,"p_file_key": string,"p_file_size": number,"p_source_id": string,"p_title": string }; Returns: string
                           },
"add_sources":
{ Args: { "p_job_id": string,"p_pages": Json }; Returns: {
              "source_id": string,"url": string
            }[]
                           },
"alerts_to_queue":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"answer_sources":
{ Args: { "p_bot_id": string,"p_source_ids": (string)[] }; Returns: Json
                           },
"apply_billing_event":
{ Args: { "p_event_id": string,"p_looked_at": string,"p_past_due_ends_at": string,"p_problem": string,"p_subscription": Json,"p_type": string }; Returns: {
              "account_deleted": boolean,"result": string,"two_subscriptions": boolean
            }[]
                           },
"begin_message":
{ Args: { "p_account_id": string,"p_bot_id": string,"p_client_message_id": string,"p_conversation_id": string,"p_text": string }; Returns: {
              "answer": Json,"languages": (string)[],"msg_limit": number,"name": string,"question_id": number,"recent": Json,"rules": Json,"state": string,"store_name": string,"used": number
            }[]
                           },
"beta_chats":
{ Args: { "p_day"?: string }; Returns: {
              "answer": string,"asked_at": string,"business": string,"chat": string,"outcome": string,"question": string
            }[]
                           },
"billing_of":
{ Args: { "p_account_id": string }; Returns: {
              "cancel_at_end": boolean,"checkout_at": string,"checkout_plan_id": string,"checkout_url": string,"customer_id": string,"is_paid": boolean,"next_plan_id": string,"plan_id": string,"status": string,"subscription_id": string
            }[]
                           },
"change_website":
{ Args: { "p_account_id": string,"p_bot_id": string,"p_host": string }; Returns: undefined
                           },
"chat_words":
{ Args: { "p_text": string }; Returns: unknown
                           },
"claim_alert":
{ Args: { "p_alert_id": string }; Returns: {
              "attempts": number,"chats_go_on": string,"email": string,"ends_at": string,"is_last": boolean,"kind": string,"msg_limit": number,"pages": number,"plan_name": string,"resets_on": string,"store_name": string,"used": number,"wait_seconds": number,"website_url": string
            }[]
                           },
"confirm_website":
{ Args: { "p_account_id": string,"p_bot_id": string }; Returns: undefined
                           },
"count_use":
{ Args: { "p_max": number,"p_uses": (string)[] }; Returns: (string)[]
                           },
"create_job":
{ Args: { "p_account_id": string,"p_bot_id": string,"p_type": string }; Returns: string
                           },
"current_period_start":
{ Args: { "p_account_id": string }; Returns: string
                           },
"current_subscription":
{ Args: { "p_account_id": string }; Returns: string
                           },
"delete_account":
{ Args: { "p_account_id": string }; Returns: string
                           },
"delete_bot":
{ Args: { "p_account_id": string,"p_bot_id": string }; Returns: undefined
                           },
"delete_source":
{ Args: { "p_account_id": string,"p_source_id": string }; Returns: string
                           },
"drop_alerts":
{ Args: { "p_account_id": string,"p_kinds": (string)[] }; Returns: undefined
                           },
"end_expired_plans":
{ Args: Record<PropertyKey, never>; Returns: {
              "ended": number,"overdue": number
            }[]
                           },
"enqueue_alert":
{ Args: { "p_account_id": string,"p_bot_id": string,"p_kind": string }; Returns: undefined
                           },
"fail_faq":
{ Args: { "p_reason": string,"p_source_id": string }; Returns: boolean
                           },
"fail_job":
{ Args: { "p_detail"?: string,"p_error": string,"p_job_id": string }; Returns: undefined
                           },
"fail_pdf":
{ Args: { "p_reason": string,"p_source_id": string }; Returns: boolean
                           },
"files_to_remove":
{ Args: { "p_account_id": string }; Returns: string[]
                           },
"finish_alert":
{ Args: { "p_alert_id": string,"p_error": string,"p_wait_seconds": number }; Returns: undefined
                           },
"finish_job_step":
{ Args: { "p_job_id": string,"p_outcome": string,"p_source_id": string }; Returns: boolean
                           },
"forget_expired_files":
{ Args: { "p_file_keys": (string)[] }; Returns: undefined
                           },
"forget_files":
{ Args: { "p_account_id": string,"p_file_keys": (string)[] }; Returns: undefined
                           },
"get_faq":
{ Args: { "p_source_id": string }; Returns: {
              "answer": string,"is_learned": boolean,"question": string
            }[]
                           },
"get_job":
{ Args: { "p_job_id": string }; Returns: {
              "account_id": string,"bot_id": string,"job_id": string,"status": string,"type": string,"updated_at": string,"website_url": string
            }[]
                           },
"get_pdf":
{ Args: { "p_source_id": string }; Returns: {
              "file_key": string,"is_learned": boolean,"is_waiting": boolean,"title": string
            }[]
                           },
"get_round":
{ Args: { "p_job_id": string }; Returns: {
              "round": number,"seconds_left": number
            }[]
                           },
"get_source":
{ Args: { "p_source_id": string }; Returns: {
              "account_id": string,"bot_id": string,"content_hash": string,"job_id": string,"source_id": string,"status": string,"title": string,"type": string,"url": string,"website_url": string
            }[]
                           },
"grant_beta":
{ Args: { "p_account": string,"p_plan": string,"p_until": string }; Returns: undefined
                           },
"has_password":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"keep_account":
{ Args: { "p_account_id": string }; Returns: boolean
                           },
"learn_faq":
{ Args: { "p_answer": string,"p_embedding": Json,"p_embedding_model": string,"p_question": string,"p_source_id": string,"p_token_count": number }; Returns: boolean
                           },
"learn_pdf":
{ Args: { "p_chunks": Json,"p_embedding_model": string,"p_left_out"?: (string)[],"p_reason": string,"p_source_id": string }; Returns: boolean
                           },
"let_in":
{ Args: { "p_email": string }; Returns: string
                           },
"list_chats":
{ Args: { "p_before"?: string,"p_before_id"?: string,"p_bot_id": string,"p_filter"?: string,"p_search"?: string }; Returns: {
              "first_question": string,"has_lead": boolean,"id": string,"last_message_at": string,"unanswered_count": number
            }[]
                           },
"list_expired_files":
{ Args: { "p_limit"?: number }; Returns: string[]
                           },
"lock_account":
{ Args: { "p_account_id": string,"p_bot_id": string }; Returns: undefined
                           },
"loses_chats":
{ Args: { "p_account_id": string,"p_at": string }; Returns: boolean
                           },
"mark_bot_seen":
{ Args: { "p_bot_id": string }; Returns: string[]
                           },
"match_chunks":
{ Args: { "p_bot_id": string,"p_candidates"?: number,"p_embedding": unknown,"p_match_count"?: number,"p_query": string }; Returns: {
              "chunk_id": number,"content": string,"heading": string,"keyword_match": boolean,"score": number,"similarity": number,"source_id": string,"url": string
            }[]
                           },
"morning_numbers":
{ Args: Record<PropertyKey, never>; Returns: {
              "ai_answers": number,"answers": number,"chats": number,"database_mb": number,"enquiries": number,"failed_emails": number,"failed_pages": number,"new_accounts": number,"not_found": number,"waiting": number
            }[]
                           },
"move_plan":
{ Args: { "p_account_id": string,"p_expires_at": string,"p_plan_id": string,"p_source": string }; Returns: undefined
                           },
"my_account_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"my_plan":
{ Args: Record<PropertyKey, never>; Returns: {
              "chats_go_on": string,"ends_at": string,"ends_because": string,"has_bills": boolean,"is_unpaid": boolean,"msg_limit": number,"next_plan_at": string,"next_plan_id": string,"pays_next_at": string,"plan_id": string,"plan_name": string,"plan_source": string,"resets_on": string,"used": number
            }[]
                           },
"name_business":
{ Args: { "p_bot_id": string,"p_name": string }; Returns: undefined
                           },
"next_period_start":
{ Args: { "p_account_id": string }; Returns: string
                           },
"pause_job":
{ Args: { "p_job_id": string,"p_round": number,"p_seconds": number,"p_source_id"?: string }; Returns: number
                           },
"peek_usage":
{ Args: { "p_account_id": string }; Returns: {
              "msg_limit": number,"used": number
            }[]
                           },
"purge_expired_history":
{ Args: { "p_limit"?: number }; Returns: number
                           },
"refresh_bot":
{ Args: { "p_bot_id": string }; Returns: undefined
                           },
"release_file":
{ Args: { "p_source_id": string }; Returns: undefined
                           },
"release_message":
{ Args: { "p_account_id": string,"p_question_id"?: number }; Returns: undefined
                           },
"replace_source_chunks":
{ Args: { "p_chunks": Json,"p_content_hash": string,"p_embedding_model": string,"p_left_out"?: (string)[],"p_source_id": string,"p_title": string }; Returns: undefined
                           },
"resolve_bot":
{ Args: { "p_public_key": string }; Returns: {
              "account_id": string,"allowed_domains": (string)[],"bot_id": string,"languages": (string)[],"look": Json,"name": string,"rules": Json,"show_powered_by": boolean,"status": string,"store_name": string
            }[]
                           },
"resume_job":
{ Args: { "p_job_id": string,"p_round": number }; Returns: boolean
                           },
"retry_faq":
{ Args: { "p_account_id": string,"p_source_id": string }; Returns: boolean
                           },
"retry_pdf":
{ Args: { "p_account_id": string,"p_source_id": string }; Returns: boolean
                           },
"save_answer":
{ Args: { "p_account_id": string,"p_bot_id": string,"p_conversation_id": string,"p_latency_ms"?: number,"p_model"?: string,"p_outcome": string,"p_question_id": number,"p_source_ids"?: (string)[],"p_text": string,"p_tokens_in"?: number,"p_tokens_out"?: number }; Returns: {
              "counted": boolean,"saved": boolean,"sources": Json
            }[]
                           },
"save_checkout":
{ Args: { "p_account_id": string,"p_plan_id": string,"p_replaces": string,"p_url": string }; Returns: string
                           },
"save_customer":
{ Args: { "p_account_id": string,"p_customer_id": string }; Returns: string
                           },
"save_faq":
{ Args: { "p_account_id": string,"p_answer": string,"p_bot_id": string,"p_question": string,"p_source_id": string }; Returns: string
                           },
"save_lead":
{ Args: { "p_account_id": string,"p_bot_id": string,"p_consent_text": string,"p_conversation_id": string,"p_email": string,"p_name": string,"p_phone": string }; Returns: undefined
                           },
"save_welcome":
{ Args: { "p_account_id": string,"p_email_words": string,"p_heard_from": string,"p_kind": string,"p_terms_version": string,"p_terms_words": string,"p_website": string,"p_whatsapp": string,"p_whatsapp_words": string }; Returns: undefined
                           },
"set_source_status":
{ Args: { "p_reason": string,"p_source_id": string,"p_status": string }; Returns: undefined
                           },
"set_yes":
{ Args: { "p_account_id": string,"p_is_yes": boolean,"p_what": string,"p_whatsapp": string,"p_words": string }; Returns: string
                           },
"settle_plan":
{ Args: { "p_account_id": string }; Returns: undefined
                           },
"start_conversation":
{ Args: { "p_account_id": string,"p_bot_id": string,"p_conversation_id"?: string,"p_is_preview"?: boolean,"p_page_url": string,"p_visitor_id": string }; Returns: {
              "conversation_id": string,"history": Json
            }[]
                           },
"usage_alert_key":
{ Args: { "p_account_id": string,"p_kind": string }; Returns: string
                           },
"use_answer":
{ Args: { "p_account_id": string }; Returns: undefined
                           },
"use_message":
{ Args: { "p_account_id": string,"p_question_id"?: number }; Returns: {
              "allowed": boolean,"msg_limit": number,"used": number
            }[]
                           },
"use_pdf":
{ Args: { "p_account_id": string }; Returns: undefined
                           },
"waiting_alerts":
{ Args: { "p_alert_id": string }; Returns: string[]
                           },
"waiting_list":
{ Args: Record<PropertyKey, never>; Returns: {
              "days_waiting": number,"email": string,"heard_from": string,"kind": string,"website": string
            }[]
                           },
"write_usage_alerts":
{ Args: { "p_account_id": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
