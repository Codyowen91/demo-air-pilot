import * as React from 'react'
import { Body, Button, Container, Head, Heading, Hr, Html, Preview, Section, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'

interface Props {
  businessName?: string
  refCode?: string
  customerName?: string
  phone?: string
  reason?: string
  urgency?: string
  isEmergency?: boolean
  triggerMessage?: string
  link?: string
}

const StaffEscalationAlert = ({ businessName, refCode, customerName, phone, reason, urgency, isEmergency, triggerMessage, link }: Props) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>{`${isEmergency ? 'Emergency' : 'Escalation'} ${refCode ?? ''}: ${reason ?? 'needs staff review'}`}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Text style={brand}>CYRALUNE · {businessName ?? 'Your business'}</Text>
        <Heading style={h1}>{isEmergency ? 'Emergency needs staff review' : 'Escalation needs staff review'}</Heading>
        <Section style={box}>
          <Text style={row}><b>Reference:</b> {refCode ?? '—'}</Text>
          <Text style={row}><b>Customer:</b> {customerName ?? 'Unknown'}</Text>
          <Text style={row}><b>Phone:</b> {phone ?? 'Not provided'}</Text>
          <Text style={row}><b>Urgency:</b> {urgency ?? '—'}</Text>
          <Text style={row}><b>Reason:</b> {reason ?? '—'}</Text>
        </Section>
        {triggerMessage ? (<><Text style={label}>Customer message</Text><Text style={quote}>{triggerMessage}</Text></>) : null}
        {link ? <Button href={link} style={button}>Open in command center</Button> : null}
        <Hr style={hr} />
        <Text style={foot}>No one has been dispatched. Review this record and contact the customer yourself.</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: StaffEscalationAlert,
  subject: (d: Record<string, any>) => `${d['isEmergency'] ? 'EMERGENCY' : 'Escalation'} ${d['refCode'] ?? ''} — ${d['reason'] ?? 'staff review needed'}`.slice(0, 150),
  displayName: 'Staff escalation alert',
  previewData: { businessName: 'Demo Air HVAC', refCode: 'E-1042', customerName: 'Jane Doe', phone: '(404) 555-0123', reason: 'No heat with infant in home', urgency: 'High', isEmergency: true, triggerMessage: 'Heat stopped and it is 55°F inside, we have a newborn.', link: 'https://cyralune.app/escalations' },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Arial, Helvetica, sans-serif', color: '#1c1917' }
const container = { padding: '28px 24px', maxWidth: '560px' }
const brand = { fontSize: '12px', letterSpacing: '0.08em', color: '#78716c', margin: '0 0 8px' }
const h1 = { fontSize: '20px', margin: '0 0 16px', color: '#1c1917' }
const box = { border: '1px solid #e7e5e4', borderRadius: '8px', padding: '12px 16px' }
const row = { fontSize: '14px', margin: '4px 0' }
const label = { fontSize: '12px', color: '#78716c', margin: '16px 0 4px' }
const quote = { fontSize: '14px', borderLeft: '3px solid #ea580c', paddingLeft: '12px', margin: '0 0 16px' }
const button = { backgroundColor: '#ea580c', color: '#ffffff', padding: '10px 18px', borderRadius: '6px', fontSize: '14px', textDecoration: 'none' }
const hr = { borderColor: '#e7e5e4', margin: '24px 0 12px' }
const foot = { fontSize: '12px', color: '#78716c' }
