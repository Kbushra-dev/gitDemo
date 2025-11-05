import { LightningElement, track } from 'lwc';

const ALL_STATES = [
    { label: 'Draft', value: 'Draft' },
    { label: 'Quoted', value: 'Quoted' },
    { label: 'Submitted', value: 'Submitted' },
    { label: 'Under Review', value: 'Under Review' },
    { label: 'Approved', value: 'Approved' },
    { label: 'Declined', value: 'Declined' }
];

export default class ProgressIndicator extends LightningElement {
    @track selectedState = 'Draft';
    @track transitionMsg = '';
    lastTransitionFrom = null;

    transitionRules = {
        Draft: ['Quoted'],
        Quoted: ['Submitted'],
        Submitted: ['Under Review', 'Approved'],
        'Under Review': ['Declined', 'Approved'],
        Approved: [],
        Declined: []
    };

    baseLeft = 80;
    spacing = 170;
    baselineTop = 40;
    branchOffset = 35;

    order = ['Draft', 'Quoted', 'Submitted', 'Under Review', 'Approved', 'Declined'];

    // completion check (keeps previous behavior)
    isCompleted(value) {
        const selectedIndex = this.order.indexOf(this.selectedState);
        const valueIndex = this.order.indexOf(value);
        if (['Approved', 'Declined'].includes(this.selectedState)) {
            return valueIndex < this.order.indexOf(this.selectedState);
        }
        return valueIndex < selectedIndex;
    }

    get allowedStates() {
        return this.transitionRules[this.selectedState] || [];
    }

    makeNode(value, left, top) {
        const def = ALL_STATES.find(s => s.value === value) || { label: value, value };
        const isCurrent = value === this.selectedState;
        const isCompleted = this.isCompleted(value);
        const isAllowed = this.allowedStates.includes(value);

        let cls = 'node';
        if (isCompleted) cls += ' completed';
        else if (isCurrent) cls += ' active';
        else if (isAllowed) cls += ' allowed';
        else cls += ' pending';

        return {
            value,
            label: def.label,
            displayContent: def.label,
            circleClass: cls,
            styley: `left:${left}px;top:${top}px;`,
            left,
            top
        };
    }

    
    get visualNodes() {
        const nodes = [];
        const X0 = this.baseLeft;
        const DX = this.spacing;
        const baseY = this.baselineTop;

        // Base linear path
        const base = ['Draft', 'Quoted', 'Submitted'];
        base.forEach((v, i) => nodes.push(this.makeNode(v, X0 + i * DX, baseY)));

        const branchX = X0 + 3 * DX;
        const upY = baseY - this.branchOffset;
        const downY = baseY + this.branchOffset;

        // Case: at Submitted -> show both branches from Submitted
        if (this.selectedState === 'Submitted') {
            nodes.push(this.makeNode('Approved', branchX, upY));
            nodes.push(this.makeNode('Under Review', branchX, downY));
            return nodes.sort((a, b) => a.left - b.left);
        }

        // Case: at Under Review -> show Under Review as branch + its children after it
        if (this.selectedState === 'Under Review') {
            nodes.push(this.makeNode('Under Review', branchX, baseY));

            // Approved and Declined after Under Review
            const nextX = branchX + DX;
            nodes.push(this.makeNode('Approved', nextX, baseY - this.branchOffset));
            nodes.push(this.makeNode('Declined', nextX, baseY + this.branchOffset));
            return nodes.sort((a, b) => a.left - b.left);
        }

        // Case: final states (Approved or Declined) — render differently depending on origin
        if (['Approved', 'Declined'].includes(this.selectedState)) {
            // If user came from Submitted (direct Approved from Submitted)
            if (this.lastTransitionFrom === 'Submitted') {
                // Show linear path Draft -> Quoted -> Submitted -> Approved (direct)
                nodes.push(this.makeNode(this.selectedState, X0 + 3 * DX, baseY));
                return nodes.sort((a, b) => a.left - b.left);
            }

            // If user came from Under Review
            if (this.lastTransitionFrom === 'Under Review') {
                // keep baseline / then Under Review at branchX
                nodes.push(this.makeNode('Under Review', branchX, baseY));

                // place final state (Approved/Declined) back on the baseline (not branched)
                const nextX = branchX + DX;
                nodes.push(this.makeNode(this.selectedState, nextX, baseY));

                return nodes.sort((a, b) => a.left - b.left);
            }


            // fallback: if lastTransitionFrom is unknown, show linear to final
            nodes.push(this.makeNode(this.selectedState, X0 + 3 * DX, baseY));
            return nodes.sort((a, b) => a.left - b.left);
        }

        // (so Approved/Under Review/Declined show in linear fashion if not in branch)
        const after = ['Approved', 'Under Review', 'Declined'];
        after.forEach((v, i) => {
            // only add if not already present
            if (!nodes.find(n => n.value === v)) {
                nodes.push(this.makeNode(v, X0 + (base.length + i) * DX, baseY));
            }
        });

        return nodes.sort((a, b) => a.left - b.left);
    }

    get connectors() {
        const nodes = this.visualNodes;
        const map = {};
        nodes.forEach(n => (map[n.value] = n));

        const conns = [];
        const pillWidth = 130;
        const pillHeight = 38;

        const addConn = (from, to, yOffset = 0) => {
            if (!map[from] || !map[to]) return;
            const n1 = map[from];
            const n2 = map[to];
            const x0 = n1.left + pillWidth;
            const y0 = n1.top + pillHeight / 2 + yOffset;
            const x1 = n2.left;
            const y1 = n2.top + pillHeight / 2;
            const dx = x1 - x0;
            const dy = y1 - y0;
            const len = Math.hypot(dx, dy);
            const angle = Math.atan2(dy, dx) * 180 / Math.PI;

            let classStr = 'connector';
            if (this.isCompleted(from) && this.isCompleted(to)) classStr += ' completed';
            else if (this.selectedState === from || this.allowedStates.includes(to)) classStr += ' active';

            conns.push({
                id: `${from}->${to}`,
                styley: `
                    left:${x0}px;
                    top:${y0}px;
                    width:${len}px;
                    height:4px;
                    transform:rotate(${angle}deg);
                    transform-origin:left center;
                    position:absolute;
                `,
                classStr
            });
        };

        addConn('Draft', 'Quoted');
        addConn('Quoted', 'Submitted');

        if (this.selectedState === 'Submitted') {
            addConn('Submitted', 'Approved', -10);
            addConn('Submitted', 'Under Review', 10);
            return conns;
        }

        if (this.selectedState === 'Under Review') {
            addConn('Submitted', 'Under Review');
            addConn('Under Review', 'Approved', -10);
            addConn('Under Review', 'Declined', 10);
            return conns;
        }

        if (['Approved', 'Declined'].includes(this.selectedState)) {
            // Behavior depends on where Approved/Declined came from
            if (this.lastTransitionFrom === 'Submitted') {
                // direct Approved from Submitted: Submitted -> Approved
                addConn('Submitted', 'Approved');
                return conns;
            }
            if (this.lastTransitionFrom === 'Under Review') {
                // Submitted -> Under Review -> Approved/Declined
                addConn('Submitted', 'Under Review');
                addConn('Under Review', this.selectedState);
                return conns;
            }
            // fallback: connect Submitted -> selectedState
            addConn('Submitted', this.selectedState);
            return conns;
        }

        // Default linear connectors for the non-branch case (when not on Submitted/Under Review/final)
        const ordered = this.visualNodes.map(n => n.value);
        for (let i = 0; i < ordered.length - 1; i++) {
            addConn(ordered[i], ordered[i + 1]);
        }
        return conns;
    }

    handleStepClick(event) {
        const value = event.currentTarget.dataset.value;
        if (this.allowedStates.includes(value)) {
            // remember where we came from so rendering can decide the correct branch
            this.lastTransitionFrom = this.selectedState;
            this.selectedState = value;
            this.transitionMsg = `Transitioned to "${value}"`;
        } else {
            this.transitionMsg = `Not allowed from "${this.selectedState}" to "${value}"`;
        }
    }
}